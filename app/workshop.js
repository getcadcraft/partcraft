/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — record fields, and reasons and rules an assistant reads; the panel's own words are in workshop-ui.js. */
/**
 * workshop.js — 0.16 MW.1776: "My workshop": the machines and materials a person has, which an assistant reads before it
 * designs. DOM-free; Node-tested (tools/partcraft-test/test-workshop.mjs). Kept in this browser (localStorage
 * `partcraft.workshop`), never in a part or a team folder; moved as `partcraft-workshop.json`.
 *
 *   clean(raw) → { version: 1, tools: [{ kind, on, name, size: {x,y,z}, link: {store,name}|null, note }],
 *                  materials: [{ name, form, thickness, w, l, count, note }], rule }          lengths in mm, 0 = not given
 *   load(storage) · save(ws, storage) · fileText(ws) · readFile(text)
 *   ticked(ws) · instruction(ws) → the one sentence for an assistant's instructions, '' when nothing is ticked
 *   resolve(ws, { printers, machines }) → the tools with their working size now ('linked' | 'typed' | 'missing')
 *   report(ws, stores) → what workshop_get answers
 *   fit(ws, stores, points, { tool, material }) → { fits, reason, … }   points = [x,y,z, x,y,z, …] of the body in mm
 *
 * The person's own words (names, notes, their rule) are data fields only: never joined to RULES, and they grant nothing.
 */
export const KEY = 'partcraft.workshop';
export const FORMAT = 'partcraft-workshop';
export const FILE_NAME = 'partcraft-workshop.json';
export const KINDS = Object.freeze(['saw', 'printer', 'laser', 'cutter', 'router', 'mill', 'lathe', 'service']);
export const FORMS = Object.freeze(['sheet', 'board', 'bar', 'rod', 'filament', 'resin', 'vinyl', 'other']);
export const LIMITS = Object.freeze({ name: 60, note: 200, rule: 200, tools: 40, materials: 200, mm: 100000, count: 100000, bytes: 256 * 1024 });
/** Which kinds may take their size from another list of the app, and which list. */
export const LINK_STORE = Object.freeze({ printer: 'printlists', router: 'machines', mill: 'machines', lathe: 'machines' });
const FLAT_KINDS = ['laser', 'saw', 'cutter', 'router'];
const FLAT_FORMS = ['sheet', 'board', 'vinyl', 'other'];
export const THICKNESS_TOLERANCE = 0.2;

export const RULES = 'Design for these machines and materials only; a part must fit the working size; use the listed thicknesses; you may split the design over two machines; say for each part which machine it is for; if nothing is ticked, ask.';
export const SENTENCE = 'This person has listed their workshop: call workshop_get before you design.';

const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, ' ').trim().slice(0, n);
const mm = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(Math.round(v * 1e6) / 1e6, LIMITS.mm) : 0);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const sameName = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

export const emptyWorkshop = () => ({ version: 1, tools: [], materials: [], rule: '' });

function cleanTool(t) {
  if (!isObj(t) || !KINDS.includes(t.kind)) return null;
  const s = isObj(t.size) ? t.size : {};
  const store = LINK_STORE[t.kind], linkName = isObj(t.link) ? text(t.link.name, LIMITS.name) : '';
  return { kind: t.kind, on: t.on === true, name: text(t.name, LIMITS.name), size: { x: mm(s.x), y: mm(s.y), z: mm(s.z) },
    link: store && linkName && t.link.store === store ? { store, name: linkName } : null, note: text(t.note, LIMITS.note),
    ...(t.round === true && t.kind === 'printer' ? { round: true } : {}) };
}
function cleanMaterial(m) {
  if (!isObj(m)) return null;
  const name = text(m.name, LIMITS.name);
  if (!name) return null;
  const count = Number.isInteger(m.count) && m.count > 0 ? Math.min(m.count, LIMITS.count) : 0;
  return { name, form: FORMS.includes(m.form) ? m.form : 'other', thickness: mm(m.thickness), w: mm(m.w), l: mm(m.l), count, note: text(m.note, LIMITS.note) };
}
const list = (a, f, max) => (Array.isArray(a) ? a.slice(0, 1000) : []).map(f).filter(Boolean).slice(0, max);

/** Untrusted input → a record that can be used; never throws. */
export function clean(raw) {
  if (!isObj(raw)) return emptyWorkshop();
  return { version: 1, tools: list(raw.tools, cleanTool, LIMITS.tools), materials: list(raw.materials, cleanMaterial, LIMITS.materials), rule: text(raw.rule, LIMITS.rule) };
}
export function load(storage = globalThis.localStorage) {
  try { return clean(JSON.parse(storage.getItem(KEY) || 'null')); } catch { return emptyWorkshop(); }
}
export function save(ws, storage = globalThis.localStorage) {
  try {
    const c = clean(ws);
    if (!c.tools.length && !c.materials.length && !c.rule) storage.removeItem(KEY); else storage.setItem(KEY, JSON.stringify(c));
    return true;
  } catch { return false; }
}
export const fileText = (ws) => JSON.stringify({ format: FORMAT, ...clean(ws) }, null, 1) + '\n';
/** A workshop file → the record. Refuses (throws) what is not one. */
export function readFile(src) {
  const s = String(src ?? '');
  if (s.length > LIMITS.bytes) throw new Error('This file is too large to be a workshop file.');
  let j;
  try { j = JSON.parse(s.replace(/^﻿/, '')); } catch { throw new Error('This file is not JSON.'); }
  if (!isObj(j) || j.format !== FORMAT || j.version !== 1) throw new Error('This is not a PartCraft workshop file (version 1).');
  return clean(j);
}

export const ticked = (ws) => !!ws?.tools?.some((t) => t.on);
export const instruction = (ws) => (ticked(ws) ? SENTENCE : '');

/** The record of another list a tool links to, or null. */
function linked(t, stores) {
  if (t.link.store === 'printlists') {
    const p = (stores.printers || []).find((x) => sameName(x.name, t.link.name));
    return p ? { size: { x: p.bed[0], y: p.bed[1], z: p.bed[2] }, round: p.shape === 'round' } : null;
  }
  const m = (stores.machines || []).find((x) => sameName(x.name, t.link.name) && x.kind === t.kind);
  return m ? { size: { x: m.travel[0], y: m.travel[1], z: m.travel[2] }, round: false } : null;
}
/** The record with each linked size written into its typed one: what a file carries to where the lists are not. */
export function withSizes(ws, stores) {
  const c = clean(ws);
  for (const t of c.tools) {
    const hit = t.link && stores ? linked(t, stores) : null;
    if (!hit) continue;
    t.size = { ...hit.size };
    if (hit.round) t.round = true; else delete t.round;
  }
  return c;
}
/** The ticked tools with the working size they have now. `stores` null: no lists here (command line), the file's sizes are used. */
export function resolve(ws, stores = {}) {
  return ws.tools.filter((t) => t.on).map((t) => {
    const hit = t.link && stores ? linked(t, stores) : null;
    const round = hit ? hit.round : t.round;
    return { kind: t.kind, name: t.name || t.link?.name || t.kind, size: { ...(hit ? hit.size : t.size) },
      sizeFrom: hit ? 'linked' : t.link && stores ? 'missing' : 'typed', ...(t.link ? { link: { ...t.link } } : {}), ...(round ? { round: true } : {}), note: t.note };
  });
}
export function report(ws, stores = {}) {
  const c = clean(ws);
  return { set: ticked(c), rules: RULES, units: 'mm; a size or thickness of 0 is not given', tools: resolve(c, stores), materials: c.materials, ownRule: c.rule };
}

// ---------------------------------------------------------------- does a body fit

/** Convex hull of [[u, v], …] (monotone chain). */
function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (seq) => { const h = []; for (const q of seq) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return half(p).concat(half(p.slice().reverse()));
}
/**
 * The boxes the body can be laid in: for each model axis taken as "up", the footprint turned in 1° steps (0° first), each
 * { up, angle, a, b, c } with c along the up axis. Tilts about two axes at once are not tried.
 */
export function boxes(points) {
  const n = Math.floor((points?.length || 0) / 3);
  if (!n) return [];
  const out = [];
  for (const up of [1, 2, 0]) {   // model Y is up
    const u = (up + 1) % 3, v = (up + 2) % 3;
    let lo = Infinity, hi = -Infinity;
    const flat = new Array(n);
    for (let i = 0; i < n; i++) {
      const w = points[i * 3 + up];
      if (w < lo) lo = w;
      if (w > hi) hi = w;
      flat[i] = [points[i * 3 + u], points[i * 3 + v]];
    }
    const h = hull(flat);
    for (let deg = 0; deg < 90; deg++) {
      const r = (deg * Math.PI) / 180, cs = Math.cos(r), sn = Math.sin(r);
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of h) {
        const a = x * cs + y * sn, b = y * cs - x * sn;
        if (a < a0) a0 = a;
        if (a > a1) a1 = a;
        if (b < b0) b0 = b;
        if (b > b1) b1 = b;
      }
      out.push({ up, angle: deg, a: a1 - a0, b: b1 - b0, c: hi - lo });
    }
  }
  return out;
}
const r3 = (v) => Math.round(v * 1000) / 1000;
const within = (need, have) => !have || need <= have + 1e-3;   // 0 = that way is not limited
const dims = (a) => a.map((v) => (v ? r3(v) : '?')).join(' × ');
/** The box with the smallest volume: what a refusal quotes. */
const tightest = (all) => all.reduce((best, x) => (x.a * x.b * x.c < best.a * best.b * best.c - 1e-6 ? x : best));

function fitsAnyWay(tool, all) {
  const { x, y, z } = tool.size;
  for (const q of all) {
    for (const [a, b, c] of [[q.a, q.b, q.c], [q.b, q.a, q.c], [q.a, q.c, q.b], [q.c, q.a, q.b], [q.b, q.c, q.a], [q.c, q.b, q.a]]) {
      const bed = tool.round ? within(Math.hypot(a, b), x) : within(a, x) && within(b, y);
      if (bed && within(c, z)) return [a, b, c];
    }
  }
  return null;
}
/** Lying flat: the up extent is the thickness, no more than the narrowest the footprint gets at any turn. */
function flatOnes(all) {
  const narrow = [Infinity, Infinity, Infinity];
  for (const q of all) narrow[q.up] = Math.min(narrow[q.up], q.a, q.b);
  return all.filter((q) => q.c <= narrow[q.up] + THICKNESS_TOLERANCE);
}
const onArea = (q, x, y) => (within(q.a, x) && within(q.b, y)) || (within(q.b, x) && within(q.a, y));

function fitFlat(tool, all, materials, wanted) {
  const flat = flatOnes(all);
  if (!flat.length) { const q = tightest(all); return { fits: false, reason: 'The part cannot be laid flat as a sheet: its smallest box is ' + dims([q.a, q.b, q.c]) + ' mm.' }; }
  const thin = flat.reduce((best, q) => (!best || q.c < best.c - 1e-6 || (Math.abs(q.c - best.c) <= 1e-6 && q.a * q.b < best.a * best.b - 1e-6) ? q : best), null);
  const { x, y, z } = tool.size;
  const onTool = flat.filter((q) => onArea(q, x, y) && (tool.kind !== 'router' || within(q.c, z)));
  if (!onTool.length) {
    const tall = tool.kind === 'router' && z && !flat.some((q) => within(q.c, z));
    return { fits: false, reason: tall
      ? 'The part is ' + r3(thin.c) + ' mm thick and the ' + tool.name + ' reaches ' + r3(z) + ' mm in height.'
      : 'Lying flat the part is ' + r3(Math.max(thin.a, thin.b)) + ' × ' + r3(Math.min(thin.a, thin.b)) + ' mm (' + r3(thin.c) + ' mm thick); the working size of the ' + tool.name + ' is ' + dims([x, y]) + ' mm.' };
  }
  const stock = wanted ? materials.filter((m) => sameName(m.name, wanted)) : materials.filter((m) => FLAT_FORMS.includes(m.form));
  if (wanted && !stock.length) return { fits: false, reason: 'No material "' + wanted + '" is listed.' };
  const right = [];
  for (const m of stock) {
    if (!m.thickness) continue;
    const q = onTool.find((k) => Math.abs(k.c - m.thickness) <= THICKNESS_TOLERANCE);
    if (!q) continue;
    right.push(m);
    const cut = onTool.find((k) => Math.abs(k.c - m.thickness) <= THICKNESS_TOLERANCE && onArea(k, m.w, m.l));
    if (cut) return { fits: true, material: m.name, thickness: r3(cut.c), footprint: [r3(cut.a), r3(cut.b)] };
  }
  const t = r3(onTool.reduce((b, q) => Math.min(b, q.c), Infinity));
  if (right.length) return { fits: false, reason: 'The part is larger than the listed piece of ' + right[0].name + ' (' + dims([right[0].w, right[0].l]) + ' mm).' };
  const listed = stock.filter((m) => m.thickness).map((m) => m.name + ' ' + r3(m.thickness) + ' mm');
  return { fits: false, reason: 'The part is ' + t + ' mm thick; ' + (listed.length ? 'the listed materials are ' + listed.join(', ') + '.' : 'no sheet or board with a thickness is listed.') };
}

function fitOne(tool, all, materials, material) {
  const { x, y, z } = tool.size;
  if (!x && !y && !z) return { fits: false, reason: 'No working size is given for the ' + tool.name + (tool.sizeFrom === 'missing' ? ' and "' + tool.link.name + '" was not found' : '') + '.' };
  if (!all.length) return { fits: false, reason: 'The body is empty.' };
  if (FLAT_KINDS.includes(tool.kind)) return fitFlat(tool, all, materials, material);
  if (material && !materials.some((m) => sameName(m.name, material))) return { fits: false, reason: 'No material "' + material + '" is listed.' };
  const how = fitsAnyWay(tool, all);
  if (how) return { fits: true, laid: how.map(r3) };
  const q = tightest(all);
  return { fits: false, reason: 'The part is ' + dims([q.a, q.b, q.c].sort((m, k) => k - m)) + ' mm at its smallest box; the working size of the ' + tool.name + ' is ' + (tool.round ? 'a round bed ' + r3(x) + ' mm across, ' + r3(z) + ' mm high' : dims([x, y, z]) + ' mm') + '. No way of laying it fits.' };
}
/** `tool` is a ticked tool's name or kind; several of one kind are tried in turn. */
export function fit(ws, stores, points, { tool, material } = {}) {
  const c = clean(ws), tools = resolve(c, stores);
  if (!tools.length) return { fits: false, reason: 'No machine is ticked in My workshop. Ask what the person has.' };
  let picked = tools.filter((t) => sameName(t.name, tool));
  if (!picked.length) picked = tools.filter((t) => sameName(t.kind, tool));
  if (!picked.length) return { fits: false, reason: 'No ticked machine is "' + text(tool, LIMITS.name) + '". The ticked ones: ' + tools.map((t) => t.kind).join(', ') + '.' };
  const all = boxes(points);
  const model = all.find((q) => q.up === 1 && q.angle === 0);
  let first = null;
  for (const t of picked) {
    const r = { ...fitOne(t, all, c.materials, material), tool: t.name, kind: t.kind, toolSize: t.size, sizeFrom: t.sizeFrom, ...(model ? { modelBox: { x: r3(model.b), y: r3(model.c), z: r3(model.a) } } : {}) };   // up = Y: a runs along Z, b along X
    if (r.fits) return r;
    first ||= r;
  }
  return first;
}
