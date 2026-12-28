/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-text.js — 0.16 MW.1425: an assembly's placed parts and joints as lines of text, and back. No DOM and no words here:
 * a mistake is { line, key, params } (a language key) or { line, message } (the assembly's own refusal, already in words).
 *
 *   part NAME of PART at X, Y, Z [turn A, B, C] [joined] [fixed] [hidden]        (mm, degrees; X then Y then Z)
 *   part NAME of PART matrix m0 … m15 …                                          a place that is not a plain move and turn
 *   joint KIND NAME from PART on END to PART on END angle 30deg offset 0mm [limit angle -90deg 90deg] [pair xx] [inside] [flip]
 *   END = FEATURE start|end · FEATURE side ENTITY · FEATURE flat N · base front|top|right · plane FEATURE
 *         (+ axis FEATURE [N] · point X Y Z) · or the end exactly, in braces
 *
 *   asmToText(asm, { world })               → text, the kept comments put back
 *   textToAsm(text, live, { world })        → { errors, asm, changed, notesChanged, lines: Map(line → { kind, id }) }
 *   asmLines(asm, { world })                → [{ kind, id, text }] in the order written
 *   asmCompose(asm, { world })              → { text, lines } (asmToText with the line each item stands on)
 *
 * 0.16 MW.1505: patterns, mirrored copies and hole sets are lines too (asm-text-sets.js), and a sub-assembly is a block:
 *   sub NAME [of "file"]   (part lines with `root` or `tied`, inner blocks, joint lines)   end sub
 * `opts.builds` (part id → build) is needed to change hole sets, copy mirrors and to move parts between blocks.
 *
 * The text is compared with the text of `live`: ONLY what differs is changed, so numbers shown rounded and everything that
 * is not written (states, studies, drawings, add-on data, part bodies) stay exactly as they were. `world` (the
 * solved places) is what a part's line shows. `live` is never changed; the answer shares its part bodies with it.
 */
import * as A from './assembly.js';
import * as V from './vec.js';
import { splitComment } from './code-view-text.js';
import { isDriven } from './asm-couple.js';
import { subById, subMembers } from './asm-sub-read.js';
import { renameSub, unlinkSub, dissolveSub, removeSub } from './asm-sub.js';
import { isLinked, emptyById, addEmptySub, removeEmptySub, movePart, moveSub } from './bom-marks.js';
import * as SETS from './asm-text-sets.js';   // 0.16 MW.1505: pattern, mirror and hole set lines
import * as PAT from './asm-pattern.js';
import * as MI from './asm-mirror.js';
import * as HS from './asm-holeset.js';

const EXTRA = ['ox', 'oy'];
const FIELD_WORDS = new Set(['of', 'at', 'turn', 'matrix', 'joined', 'fixed', 'hidden', 'root', 'tied']);

// ---------------------------------------------------------------- words
/** A line cut into words: bare words, "strings" (with an optional :n after), {…} blocks. Commas separate. */
export function tokens(code) {
  const out = [];
  let i = 0;
  const stringEnd = (j) => { for (j++; j < code.length; j++) { if (code[j] === '\\') j++; else if (code[j] === '"') return j + 1; } return -1; };
  while (i < code.length) {
    const c = code[i];
    if (/[\s,]/.test(c)) { i++; continue; }
    if (c === '"') {
      const e = stringEnd(i);
      if (e < 0) return null;
      let s;
      try { s = JSON.parse(code.slice(i, e)); } catch { return null; }
      const m = /^:(\d{1,6})/.exec(code.slice(e));
      out.push({ s, q: true, n: m ? +m[1] : 0, raw: code.slice(i, e + (m ? m[0].length : 0)) });
      i = e + (m ? m[0].length : 0);
      continue;
    }
    if (c === '{') {
      let depth = 0, j = i;
      for (; j < code.length; j++) {
        if (code[j] === '"') { const e = stringEnd(j); if (e < 0) return null; j = e - 1; }
        else if (code[j] === '{') depth++;
        else if (code[j] === '}' && !--depth) break;
      }
      if (depth) return null;
      let v;
      try { v = JSON.parse(code.slice(i, j + 1)); } catch { return null; }
      out.push({ s: '{', obj: v, raw: code.slice(i, j + 1) });
      i = j + 1;
      continue;
    }
    const m = /^[^\s,"{]+/.exec(code.slice(i));
    const k = /^(.*?):(\d{1,6})$/.exec(m[0]);
    out.push({ s: k ? k[1] : m[0], q: false, n: k ? +k[2] : 0, raw: m[0] });
    i += m[0].length;
  }
  return out;
}

const bare = (s) => /^[^\s,"#{}:]+$/.test(s);
export const word = (s, n = 0) => (bare(s) ? s : JSON.stringify(s)) + (n > 1 ? ':' + n : '');
const refOf = (tk) => tk.s + '\n' + (tk.n > 1 ? tk.n : 1);

/** id → { name, n, text }: the same name a second time is written Name:2. */
export function refs(list, nameOf) {
  const seen = new Map(), out = new Map();
  for (const x of list) {
    const name = nameOf(x), n = (seen.get(name) || 0) + 1;
    seen.set(name, n);
    out.set(x.id, { name, n, key: name + '\n' + n, text: word(name, n) });
  }
  return out;
}
const partRefs = (asm) => refs(Object.entries(asm.parts).map(([id, p]) => ({ id, name: p.name })), (p) => p.name);
/** The placed parts the text writes: copies a pattern, mirror or hole set makes are theirs, not lines. */
export const writtenParts = (asm) => asm.instances.filter((i) => !i.pat && !i.mir && !i.hs);
const writtenJoints = (asm, insts) => asm.joints.filter((j) => insts.has(j.a.inst) && insts.has(j.b.inst));

// ---------------------------------------------------------------- places
export const num = (v) => { const s = String(Number(v.toFixed(6))); return s === '-0' ? '0' : s; };
const DEG = 180 / Math.PI;

/** { at, turn } of a place that is a plain move and turn, or null. */
export function moveTurn(m) {
  if (m[3] || m[7] || m[11] || m[15] !== 1) return null;
  const c = [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (Math.abs(V.dot(c[i], c[j]) - (i === j ? 1 : 0)) > 1e-8) return null;
  if (V.dot(V.cross(c[0], c[1]), c[2]) < 0) return null;
  const sy = Math.max(-1, Math.min(1, -m[2]));
  let x, y, z;
  if (Math.abs(sy) > 1 - 1e-12) { y = Math.sign(sy) * Math.PI / 2; x = Math.atan2(Math.sign(sy) * m[4], m[5]); z = 0; }
  else { y = Math.asin(sy); x = Math.atan2(m[6], m[10]); z = Math.atan2(m[1], m[0]); }
  return { at: [m[12], m[13], m[14]], turn: [x * DEG, y * DEG, z * DEG] };
}
/** The place of a move and a turn (about X, then Y, then Z). */
export function placeOf(at, turn) {
  const [cx, cy, cz] = turn.map((a) => Math.cos(a / DEG)), [sx, sy, sz] = turn.map((a) => Math.sin(a / DEG));
  return [cz * cy, sz * cy, -sy, 0,
    cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx, 0,
    cz * sy * cx + sz * sx, sz * sy * cx - cz * sx, cy * cx, 0,
    at[0], at[1], at[2], 1].map((v) => (Math.abs(v) < 1e-15 ? 0 : v));
}
const shownPlace = (asm, inst, world) => (inst === asm.instances[0] ? inst.place : world?.get(inst.id) || inst.place);

// ---------------------------------------------------------------- joint ends
const featuresOf = (asm, instId) => { const i = asm.instances.find((x) => x.id === instId); return asm.parts[i?.part]?.part?.features || []; };
export function featureWord(features, id) {
  const f = features.find((x) => x.id === id);
  if (f?.name && f.name !== 'base' && f.name !== 'plane' && features.filter((x) => x.name === f.name).length === 1 && !/^f\d+$/.test(f.name)) return word(f.name);
  return id;
}
export function featureId(features, tk) {
  if (!tk) return null;
  const named = features.filter((x) => x.name === tk.s);
  if (named.length === 1) return named[0].id;
  return /^f\d{1,16}$/.test(tk.s) ? tk.s : null;
}
const only = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
const exact = (e) => { const { inst, ...rest } = e; return JSON.stringify(rest); };

export function endText(asm, end) {
  const fs = featuresOf(asm, end.inst), p = end.plane;
  let head = null;
  if (p && only(end, ['inst', 'plane', 'axis', 'at', 'center'])) {
    if (p.kind === 'face' && (p.face === 'start' || p.face === 'end') && only(p, ['kind', 'feature', 'face'])) head = `${featureWord(fs, p.feature)} ${p.face}`;
    else if (p.kind === 'face' && (p.face === 'side' || p.face === 'flat') && only(p, ['kind', 'feature', 'face', 'entity'])) head = `${featureWord(fs, p.feature)} ${p.face} ${word(String(p.entity))}`;
    else if (p.kind === 'base' && only(p, ['kind', 'name'])) head = `base ${p.name}`;
    else if (p.kind === 'ref' && only(p, ['kind', 'feature'])) head = `plane ${featureWord(fs, p.feature)}`;
  }
  if (head === null) { const { inst, ...rest } = end; return JSON.stringify(rest); }
  if (end.axis) head += ` axis ${featureWord(fs, end.axis.feature)}` + (end.axis.index !== undefined ? ` ${end.axis.index}` : '');
  if (end.at) head += ` point ${end.at.join(' ')}`;
  if (end.center) head += ' center';   // MW.1592
  return head;
}

/** The end written at tk[k…] for the placed part `instId` → [end, next k] or null. */
export function readEnd(asm, instId, tk, k) {
  if (tk[k]?.obj && typeof tk[k].obj === 'object') { const { inst, ...rest } = tk[k].obj; return [{ inst: instId, ...rest }, k + 1]; }
  const fs = featuresOf(asm, instId), a = tk[k], b = tk[k + 1];
  if (!a || !b) return null;
  let plane = null;
  if (!a.q && a.s === 'base') { if (!['front', 'top', 'right'].includes(b.s)) return null; plane = { kind: 'base', name: b.s }; k += 2; }
  else if (!a.q && a.s === 'plane') { const f = featureId(fs, b); if (!f) return null; plane = { kind: 'ref', feature: f }; k += 2; }
  else {
    const f = featureId(fs, a);
    if (!f) return null;
    if (b.s === 'start' || b.s === 'end') { plane = { kind: 'face', feature: f, face: b.s }; k += 2; }
    else if ((b.s === 'side' || b.s === 'flat') && tk[k + 2]) { plane = { kind: 'face', feature: f, face: b.s, entity: tk[k + 2].s }; k += 3; }
    else return null;
  }
  const end = { inst: instId, plane };
  if (tk[k]?.s === 'axis' && !tk[k].q) {
    const f = featureId(fs, tk[k + 1]);
    if (!f) return null;
    end.axis = { feature: f };
    k += 2;
    if (tk[k] && /^\d{1,4}$/.test(tk[k].s)) end.axis.index = +tk[k++].s;
  }
  if (tk[k]?.s === 'point' && !tk[k].q) {
    const at = [1, 2, 3].map((n) => Number(tk[k + n]?.s ?? NaN));
    if (!at.every(Number.isFinite)) return null;
    end.at = at;
    k += 4;
  }
  if (tk[k]?.s === 'center' && !tk[k].q) { end.center = true; k++; }
  return [end, k];
}

// ---------------------------------------------------------------- writing
const unitOf = (k) => (EXTRA.includes(k) ? 'mm' : A.VALUE_UNIT[k]);
/** The values a joint's line shows. */
export function valueKeys(j) {
  const keys = [...new Set([...A.setupOf(j), ...A.dofOf(j)])];
  if (A.XY_TYPES.has(j.type)) for (const k of EXTRA) if (j[k]) keys.push(k);
  return keys;
}

const groupsOf = (asm) => [...(asm.subs || []), ...(asm.emptySubs || [])];

/** Parts, then the sub-assembly blocks, then joints (inside a block the same), then patterns, mirrors and hole sets. */
export function asmLines(asm, { world = null, builds = null, warn = null } = {}) {
  const parts = writtenParts(asm), pr = partRefs(asm), ir = refs(parts, (i) => i.name), out = [];
  const free = A.freeIds(asm), first = asm.instances[0];
  const joints = writtenJoints(asm, ir), jr = refs(joints, (j) => j.name);
  const groups = groupsOf(asm), gr = refs(groups, (g) => g.name), known = new Set(groups.map((g) => g.id));
  const inside = (x) => (x && known.has(x) ? x : null);
  const partLine = (i, g, pad) => {
    const m = shownPlace(asm, i, world), mt = moveTurn(m);
    const pos = !mt ? 'matrix ' + m.join(' ') : 'at ' + mt.at.map(num).join(', ') + (mt.turn.some((a) => num(a) !== '0') ? ' turn ' + mt.turn.map(num).join(', ') : '');
    const flags = (i === first ? ' fixed' : free.has(i.id) ? '' : ' joined') + (i.hidden ? ' hidden' : '') + (g?.root === i.id ? ' root' : '') + (g?.ties?.[i.id] ? ' tied' : '');
    out.push({ kind: 'inst', id: i.id, text: `${pad}part ${ir.get(i.id).text} of ${pr.get(i.part).text} ${pos}${flags}` });
  };
  const jointLine = (j, pad) => {
    let s = `joint ${j.type} ${jr.get(j.id).text} from ${ir.get(j.a.inst).text} on ${endText(asm, j.a)} to ${ir.get(j.b.inst).text} on ${endText(asm, j.b)}`;
    for (const k of valueKeys(j)) s += ` ${k} ${num(j[k] || 0)}${unitOf(k)}`;
    for (const k of A.dofOf(j)) { const L = A.limitOf(j, k); if (L) s += ` limit ${k} ${num(L.min)}${unitOf(k)} ${num(L.max)}${unitOf(k)}`; }
    if (j.level) s += ' level';   // MW.1592
    if (j.type === 'tangent') s += ` pair ${j.pair}` + (j.inside ? ' inside' : '') + (j.flip ? ' flip' : '');
    out.push({ kind: 'joint', id: j.id, text: pad + s });
  };
  const level = (gid, depth) => {
    const pad = '  '.repeat(depth), g = gid ? subById(asm, gid) : null;
    for (const i of parts) if (inside(i.sub) === gid) partLine(i, g, pad);
    for (const c of groups) {
      if (inside(c.parent) !== gid) continue;
      out.push({ kind: 'sub', id: c.id, text: `${pad}sub ${gr.get(c.id).text}` + (c.source?.linked ? ` of ${JSON.stringify(c.source.file || '')}` : '') });
      level(c.id, depth + 1);
      out.push({ kind: 'sub-end', id: c.id + '/end', text: pad + 'end sub' });
    }
    for (const j of joints) if (inside(j.sub) === gid) jointLine(j, pad);
  };
  level(null, 0);
  out.push(...SETS.setLines(asm, { builds, warn }));
  return out;
}

/** The text with the kept comments, and which line stands for what. → { text, lines: Map(line → { kind, id, sel? }) } */
export function asmCompose(asm, opts = {}) {
  const notes = asm.codeNotes || {}, out = [], lines = new Map();
  for (const l of asmLines(asm, opts)) {
    const n = notes[l.id];
    if (l.warn) out.push(l.warn);
    if (n) out.push(...n.lead);
    out.push(n?.trail ? `${l.text}   ${n.trail}` : l.text);
    lines.set(out.length, { kind: l.kind, id: l.id, ...(l.sel ? { sel: l.sel } : {}) });
  }
  if (notes['\nend']) out.push(...notes['\nend'].lead);
  return { text: out.join('\n') + '\n', lines };
}
export const asmToText = (asm, opts) => asmCompose(asm, opts).text;

// ---------------------------------------------------------------- reading
class Bad extends Error { constructor(key, params) { super(key); this.key = key; this.params = params; } }
export const bad = (key, params) => new Bad('asmtext.err.' + key, params);

export function value(tk, unit) {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(deg|mm)?$/.exec(tk?.s ?? '');
  if (!m) throw bad('number', { word: tk?.raw ?? '' });
  if (m[2] && m[2] !== unit) throw bad('unit', { word: tk.raw, unit });
  const v = Number(m[1]);
  if (!Number.isFinite(v) || Math.abs(v) > (unit === 'deg' ? 3600 : 1e6)) throw bad('range', { word: tk.raw });
  return v;
}

function readPartLine(tk) {
  if (tk.length < 4 || tk[2].s !== 'of' || tk[2].q) throw bad('part_shape');
  const x = { ref: tk[1], of: tk[3], pos: null, fixed: false, hidden: false, root: false, tied: false };
  const nums = (k, n) => { const v = tk.slice(k, k + n).map((y) => Number(y.s)); if (v.length !== n || !v.every((y) => Number.isFinite(y) && Math.abs(y) <= 1e9)) throw bad('place'); return v; };
  for (let k = 4; k < tk.length;) {
    const w = tk[k].q ? '' : tk[k].s;
    if (!FIELD_WORDS.has(w)) throw bad('word', { word: tk[k].raw });
    if (w === 'at') { x.pos = { ...x.pos, at: nums(k + 1, 3) }; k += 4; }
    else if (w === 'turn') { x.pos = { ...x.pos, turn: nums(k + 1, 3) }; k += 4; }
    else if (w === 'matrix') { x.pos = { matrix: nums(k + 1, 16) }; k += 17; }
    else { if (w !== 'joined' && w !== 'of') x[w] = true; k++; }
  }
  if (!x.pos) throw bad('place');
  if (!x.pos.matrix) x.pos = { at: x.pos.at || [0, 0, 0], turn: x.pos.turn || [0, 0, 0] };
  return x;
}

function readJointHead(tk) {
  if (tk.length < 6 || tk[3].s !== 'from' || tk[3].q) throw bad('joint_shape');
  if (!Object.hasOwn(A.JOINT_TYPES, tk[1].s)) throw bad('kind', { word: tk[1].raw });
  return { type: tk[1].s, ref: tk[2] };
}
/** The rest of a joint line, once the placed parts are known (`find(token)` → { id } or { gone }). */
function readJointBody(asm, tk, type, find) {
  let k = 4;
  const side = () => {
    const name = tk[k++];
    if (!name) throw bad('joint_shape');
    const hit = find(name);
    if (!hit) throw bad('no_part', { name: name.s });
    if (tk[k]?.s !== 'on') throw bad('joint_shape');
    const got = readEnd(asm, hit.id, tk, k + 1);
    if (!got) throw bad('end');
    k = got[1];
    return got[0];
  };
  const a = side();
  if (tk[k]?.s !== 'to') throw bad('joint_shape');
  k++;
  const b = side();
  const x = { a, b, values: {}, limits: {}, pair: null, inside: false, flip: false, level: false };
  const keys = new Set([...(A.JOINT_DOF[type] || []), ...(type === 'tangent' ? Object.keys(A.VALUE_UNIT) : A.JOINT_SETUP[type] || []), ...(A.XY_TYPES.has(type) ? EXTRA : [])]);
  while (k < tk.length) {
    const w = tk[k].s;
    if (w === 'limit') {
      const key = tk[k + 1]?.s;
      if (!(A.JOINT_DOF[type] || []).includes(key)) throw bad('limit_name', { word: key || '' });
      x.limits[key] = { min: value(tk[k + 2], unitOf(key)), max: value(tk[k + 3], unitOf(key)) };
      if (!(x.limits[key].min < x.limits[key].max)) throw bad('limit_order');
      k += 4;
    } else if (w === 'pair' && type === 'tangent') { x.pair = tk[k + 1]?.s; k += 2; }
    else if ((w === 'inside' || w === 'flip') && type === 'tangent') { x[w] = true; k++; }
    else if (w === 'level' && type === 'planar') { x.level = true; k++; }
    else if (keys.has(w)) { x.values[w] = value(tk[k + 1], unitOf(w)); k += 2; }
    else throw bad('word', { word: tk[k].raw });
  }
  return x;
}

/** Pair the text's lines with the live lines they stand for: by name, then a renamed one by what else it says. */
function pair(textItems, liveItems, sameRest, sameKind) {
  const hit = new Map(), used = new Set();
  const take = (t, l) => { hit.set(t, l); used.add(l); };
  const byKey = new Map(liveItems.map((l) => [l.key, l]));
  for (const t of textItems) { const l = byKey.get(refOf(t.ref)); if (l && !used.has(l)) take(t, l); }
  const restT = () => textItems.filter((t) => !hit.has(t)), restL = () => liveItems.filter((l) => !used.has(l));
  for (const t of restT()) { const l = restL().find((c) => sameRest(t, c)); if (l) take(t, l); }
  for (const t of restT()) {
    const c = restL().filter((l) => sameKind(t, l));
    if (c.length === 1 && restT().filter((u) => sameKind(u, c[0])).length === 1) take(t, c[0]);
  }
  return { hit, gone: restL() };
}

const clone = (v) => JSON.parse(JSON.stringify(v));
const jsonEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const cleanName = (s, max) => String(s).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
/** A copy of the assembly to change; the part bodies are shared (the panel need not build them again). */
const workCopy = (live) => ({ ...clone({ ...live, parts: {} }), parts: { ...live.parts } });

/** The comments of the text, by the line they stand above. */
function notesOf(rows, idAt) {
  const out = {};
  let lead = [];
  for (const r of rows) {
    if (!r.code.trim()) { if (!r.text.trimStart().startsWith('#!')) lead.push(r.text.replace(/\s+$/, '')); continue; }   // `#!`: a note PartCraft wrote itself
    const id = idAt.get(r.n)?.id;
    if (id && (lead.length || r.comment)) out[id] = { lead, ...(r.comment ? { trail: r.comment.trim() } : {}) };
    lead = [];
  }
  while (lead.length && !lead[lead.length - 1].trim()) lead.pop();
  if (lead.length) out['\nend'] = { lead };
  return Object.keys(out).length ? out : null;
}

export function textToAsm(text, live, { world = null, builds = null } = {}) {
  const errors = [], lines = new Map();
  const at = (line, fn) => {
    try { return fn(); } catch (e) { errors.push(e instanceof Bad ? { line, key: e.key, params: e.params } : { line, message: e.message }); return undefined; }
  };
  const raw = String(text ?? '').replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  if (raw.length && raw[raw.length - 1] === '') raw.pop();
  const rows = raw.map((t, i) => { const [code, comment] = splitComment(t); return { n: i + 1, text: t, code, comment }; });
  const partLines = [], jointLines = [], setRows = [], blocks = [], open = [];
  for (const r of rows) {
    if (!r.code.trim()) continue;
    at(r.n, () => {
      const tk = tokens(r.code);
      if (!tk) throw bad('quote');
      const w = tk[0].q ? '' : tk[0].s;
      if (w === 'part') partLines.push({ n: r.n, tk, block: open.at(-1) || null, ...readPartLine(tk) });
      else if (w === 'joint') jointLines.push({ n: r.n, tk, ...readJointHead(tk) });
      else if (SETS.SET_WORDS.has(w)) setRows.push({ n: r.n, tk, ...SETS.readSetHead(tk) });
      else if (w === 'sub') {
        const of = tk.length === 4 && tk[2].s === 'of' && !tk[2].q;
        if (!tk[1] || (tk.length !== 2 && !of)) throw bad('sub_shape');
        const b = { n: r.n, ref: tk[1], file: of ? tk[3].s : null, parent: open.at(-1) || null, parts: [], endN: 0, gid: null, live: null };
        blocks.push(b); open.push(b);
      } else if (w === 'end') {
        if (tk.length !== 2 || tk[1].s !== 'sub' || !open.length) throw bad('end_sub');
        open.pop().endN = r.n;
      } else throw bad('first_word', { word: tk[0].raw });
    });
  }
  for (const b of open) errors.push({ line: b.n, key: 'asmtext.err.open_sub' });
  const fail = () => ({ errors: errors.sort((a, b) => a.line - b.line), asm: null, changed: false, notesChanged: false, lines });
  if (errors.length) return fail();

  const out = workCopy(live);
  const parts = writtenParts(live), ir = refs(parts, (i) => i.name), pr = partRefs(live);
  const prBy = new Map([...pr].map(([id, r]) => [r.key, id]));
  const jointsLive = writtenJoints(live, ir), jr = refs(jointsLive, (j) => j.name);
  const canon = new Map(asmLines(live, { world }).map((l) => [l.id, l.text]));

  // -------- pattern, mirror and hole set lines: which stands for which; those whose line is gone go first (with their copies)
  const liveSets = SETS.setLines(live).map((l) => ({ id: l.id, tk: tokens(l.text) }));
  for (const l of liveSets) Object.assign(l, SETS.readSetHead(l.tk));
  for (const l of liveSets) l.key = refOf(l.ref);
  const restOf = (x) => x.tk.slice(x.k - (x.kind === 'holes' ? (x.repeat ? 3 : 1) : x.sub ? 2 : 1)).map((y) => y.raw).join(' ');
  const S = pair(setRows, liveSets, (t, l) => t.kind === l.kind && t.sub === l.sub && restOf(t) === restOf(l), (t, l) => t.kind === l.kind && t.sub === l.sub && (t.kind !== 'pattern' || t.type === l.type));
  for (const [t, l] of [...S.hit]) if (t.kind !== l.kind || t.sub !== l.sub) { S.hit.delete(t); S.gone.push(l); }
  for (const l of S.gone) {
    if (l.kind === 'pattern') PAT.deletePattern(out, l.id);
    else if (l.kind === 'holes') HS.deleteHoleSet(out, l.id);
    else if (l.sub) MI.deleteMirrorSet(out, l.id);
    else if (out.mirrors?.some((m) => m.id === l.id)) MI.deleteMirror(out, l.id);
  }
  const all = SETS.allRefs(live), derived = new Map(), byRef = new Map([...all].map(([id, r]) => [r.key, id]));
  for (const i of live.instances) {
    const by = i.pat ? live.patterns?.find((p) => p.id === i.pat)?.name : i.hs ? live.holeSets?.find((h) => h.id === i.hs)?.name : i.mir ? i.name : null;
    if (by !== null && by !== undefined) derived.set(all.get(i.id).key, by);
  }

  // -------- placed parts
  const liveParts = parts.map((i) => ({ id: i.id, key: ir.get(i.id).key, i, was: readPartLine(tokens(canon.get(i.id))) }));
  for (const t of partLines) t.pid = at(t.n, () => { const p = prBy.get(refOf(t.of)); if (!p) throw bad('new_part', { name: t.of.s }); return p; });
  if (errors.length) return fail();
  const rest = (x) => jsonEq([x.pos, x.fixed, x.hidden], null) ? '' : JSON.stringify([x.pos, x.fixed, x.hidden]);
  const P = pair(partLines, liveParts, (t, l) => t.pid === l.i.part && rest(t) === rest(l.was), (t, l) => t.pid === l.i.part);

  const textRef = new Map();   // ref in the text → placed part id
  const newNames = new Map();  // id → new name
  let nextSeq = out.seq;
  for (const t of partLines) {
    at(t.n, () => {
      const l = P.hit.get(t), key = refOf(t.ref);
      if (textRef.has(key)) throw bad('twice', { name: t.ref.s });
      let id;
      if (l) {
        id = l.id;
        if (t.pid !== l.i.part) throw bad('other_part', { name: l.i.name });
        if (l.key !== key) newNames.set(id, cleanName(t.ref.s, 80));
      } else {
        const inst = A.insertPart(out, null, { pid: t.pid, place: t.pos.matrix || placeOf(t.pos.at, t.pos.turn) });
        nextSeq = out.seq;
        inst.name = cleanName(t.ref.s, 80);
        if (t.hidden) inst.hidden = true;
        id = inst.id;
        newNames.set(id, inst.name);
      }
      textRef.set(key, id);
      lines.set(t.n, { kind: 'inst', id });
    });
  }
  for (const [id, name] of newNames) {
    const n = [...lines].find(([, v]) => v.id === id)[0];
    at(n, () => {
      if (!name) throw bad('name');
      if (out.instances.some((i) => i.id !== id && (newNames.get(i.id) ?? i.name) === name)) throw bad('name_taken', { name });
    });
  }
  if (errors.length) return fail();

  // -------- sub-assembly blocks: which stands for which
  const groups = groupsOf(live), gr = refs(groups, (g) => g.name), isEmpty = (g) => !!emptyById(live, g.id);
  const usedG = new Set();
  const give = (b, g) => { b.live = g; b.gid = g.id; usedG.add(g.id); };
  for (const b of blocks) { const g = groups.find((x) => !usedG.has(x.id) && gr.get(x.id).key === refOf(b.ref)); if (g) give(b, g); }
  for (const b of blocks) if (b.live === null) {
    const mine = new Set(partLines.filter((t) => t.block === b && P.hit.has(t)).map((t) => P.hit.get(t).id));
    const c = groups.filter((g) => !usedG.has(g.id) && !isEmpty(g) && (() => { const m = parts.filter((i) => i.sub === g.id); return m.length > 0 && m.every((i) => mine.has(i.id)); })());
    if (c.length === 1) give(b, c[0]);
  }
  {
    const lone = blocks.filter((b) => !b.live && !partLines.some((t) => t.block === b)), free = groups.filter((g) => !usedG.has(g.id) && isEmpty(g));
    if (lone.length === 1 && free.length === 1) give(lone[0], free[0]);
  }
  const goneGroups = groups.filter((g) => !usedG.has(g.id));
  const unlinking = blocks.filter((b) => b.live && b.live.source?.linked && b.file === null).map((b) => b.live.id);
  /** Is the content of this group still the linked file's after this edit? */
  const locked = (gid) => {
    for (let g = subById(live, gid), n = 0; g && n < 20; g = g.parent && subById(live, g.parent), n++) if (((g.source?.linked && !unlinking.includes(g.id)) || g.gen) && !goneGroups.includes(g)) return true;   // MW.1669: a script's sub-assembly is not edited as text
    return false;
  };
  for (const t of partLines) {
    const l = P.hit.get(t);
    if (!l?.i.sub) continue;
    at(t.n, () => {
      const stays = (t.block?.gid || null) === l.i.sub;
      if (stays && (t.root !== l.was.root || t.tied !== l.was.tied)) throw bad('root_tied');
      if (locked(l.i.sub) && (l.key !== refOf(t.ref) || !jsonEq(t.pos, l.was.pos) || t.hidden !== l.was.hidden)) throw bad('sub', { name: l.i.name });
    });
  }
  if (errors.length) return fail();

  // moves (as dragging them would: assembly.js refuses the fixed part and parts set by joints), then names and hidden
  for (const t of partLines) {
    const l = P.hit.get(t);
    if (!l) continue;
    at(t.n, () => {
      const was = l.was.pos, is = t.pos;
      const inst = out.instances.find((i) => i.id === l.id);
      if (!jsonEq(was, is)) {
        const old = shownPlace(live, l.i, world);
        let next;
        if (is.matrix) next = is.matrix;
        else {
          const mt = moveTurn(old), turnKept = was.turn && jsonEq(was.turn, is.turn);
          next = turnKept ? [...old] : placeOf([0, 0, 0], is.turn);
          for (let k = 0; k < 3; k++) next[12 + k] = mt && was.at && was.at[k] === is.at[k] ? old[12 + k] : is.at[k];
        }
        // the same move from the stored place, as a drag makes it
        const place = next.every((v, k) => v === old[k]) ? null : jsonEq(old, l.i.place) ? next : V.matMul(V.matMul(next, A.rigidInverse(old)), l.i.place);
        if (place) A.moveInstance(out, l.id, place);
      }
      if (t.hidden !== l.was.hidden) { if (t.hidden) inst.hidden = true; else delete inst.hidden; }
    });
  }
  // -------- which parts and joints are gone
  const goneParts = new Set(P.gone.map((l) => l.id));
  const removed = new Set();   // parts that went with their whole block
  const ready = () => { if (!builds || out.instances.some((i) => !builds.get(i.part)?.mesh && !i.unloaded)) throw bad('building'); return builds; };
  // blocks deleted with their lines
  for (const g of goneGroups) {
    at(1, () => {
      if (emptyById(live, g.id)) { removeEmptySub(out, g.id); return; }
      const members = subMembers(live, g.id);
      if (!subById(out, g.id) || !members.every((i) => goneParts.has(i.id))) return;
      removeSub(out, g.id);
      for (const i of members) removed.add(i.id);
    });
  }
  // new blocks
  for (const b of blocks) {
    if (b.live) continue;
    at(b.n, () => {
      if (b.file !== null) throw bad('use_insert');
      const up = b.parent?.gid && subById(out, b.parent.gid) ? b.parent.gid : null;
      const e = addEmptySub(out, up);
      e.name = cleanName(b.ref.s, 80);
      if (!e.name) throw bad('name');
      b.gid = e.id;
    });
  }
  // renamed, unlinked
  for (const b of blocks) {
    if (!b.live) continue;
    at(b.n, () => {
      const g = b.live, name = cleanName(b.ref.s, 80);
      if (b.file !== null && (!g.source?.linked || b.file !== (g.source.file || ''))) throw bad('use_insert');
      if (unlinking.includes(g.id)) unlinkSub(out, g.id);
      if (gr.get(g.id).key === refOf(b.ref)) return;
      if (!name) throw bad('name');
      const e = emptyById(out, g.id);
      if (e) e.name = name; else renameSub(out, g.id, name);
    });
  }
  // blocks deleted whose lines stayed: their parts go to what holds them
  for (const g of goneGroups) if (!emptyById(live, g.id) && subById(out, g.id)) at(1, () => dissolveSub(out, g.id, world));
  // a part line in another block; then a whole block in another one
  for (const t of partLines) {
    const id = textRef.get(refOf(t.ref)), inst = out.instances.find((i) => i.id === id), to = t.block?.gid || null;
    if (!inst || (inst.sub || null) === to) continue;
    at(t.n, () => movePart(out, ready(), id, to));
  }
  for (const b of blocks) {
    const to = b.parent?.gid || null, e = emptyById(out, b.gid), g = e || subById(out, b.gid);
    if (!g || (g.parent || null) === to) continue;
    at(b.n, () => {
      if (e) { if (to && !subById(out, to)) throw bad('empty_nest'); e.parent = to; }
      else moveSub(out, ready(), b.gid, to);
    });
  }
  {
    const seen = new Set();
    for (const g of groupsOf(out)) {
      const b = blocks.find((x) => x.gid === g.id);
      if (seen.has(g.name) && b) errors.push({ line: b.n, key: 'asmtext.err.name_taken', params: { name: g.name } });
      seen.add(g.name);
    }
  }
  for (const b of blocks) if (b.gid) { lines.set(b.n, { kind: 'sub', id: b.gid }); if (b.endN) lines.set(b.endN, { kind: 'sub-end', id: b.gid + '/end' }); }
  for (const [id, name] of newNames) { const i = out.instances.find((x) => x.id === id); if (i) i.name = name; }
  if (errors.length) return fail();

  const oldRef = new Map(liveParts.map((l) => [l.key, l.id]));
  const find = (tk) => {
    const key = refOf(tk), id = textRef.get(key) ?? (oldRef.has(key) ? oldRef.get(key) : null);
    if (!id && derived.has(key)) throw bad('copy_joint', { name: tk.s, by: derived.get(key) });
    return id ? { id } : null;
  };

  // -------- joints
  const liveJoints = jointsLive.map((j) => ({ id: j.id, key: jr.get(j.id).key, j, code: canon.get(j.id) }));
  for (const t of jointLines) t.body = at(t.n, () => readJointBody(out, t.tk, t.type, find));
  if (errors.length) return fail();
  const sig = (x) => JSON.stringify([x.a, x.b, x.values, x.limits, x.pair, x.inside, x.flip, x.level]);
  for (const l of liveJoints) l.was = readJointBody(live, tokens(l.code), l.j.type, (tk) => (oldRef.has(refOf(tk)) ? { id: oldRef.get(refOf(tk)) } : null));
  const ends = (x) => JSON.stringify([x.a, x.b]);
  const J = pair(jointLines, liveJoints, (t, l) => t.type === l.j.type && sig(t.body) === sig(l.was), (t, l) => t.type === l.j.type && ends(t.body) === ends(l.was));

  const known = new Set();   // part id + end, for every end the assembly's text shows
  const endKey = (asm, e) => (asm.instances.find((i) => i.id === e.inst)?.part || '') + '\n' + exact(e);
  for (const l of liveJoints) for (const e of [l.was.a, l.was.b]) known.add(endKey(live, e));

  const bare = (x) => JSON.stringify([x.a, x.b].map(({ center: _c, ...e }) => e));
  const goneJoints = new Set(J.gone.map((l) => l.id));
  for (const l of J.gone) {
    if (l.j.sub && locked(l.j.sub) && !goneParts.has(l.j.a.inst) && !goneParts.has(l.j.b.inst)) errors.push({ line: 1, key: 'asmtext.err.sub', params: { name: l.j.name } });
  }
  const added = [];
  const jointNames = new Map();
  for (const t of jointLines) {
    const l = J.hit.get(t), b = t.body;
    at(t.n, () => {
      const dead = [b.a, b.b].find((e) => goneParts.has(e.inst));
      if (dead) {
        if (l && sig(b) === sig(l.was) && l.key === refOf(t.ref) && t.type === l.j.type) { goneJoints.add(l.id); return; }   // goes with its part, as with the mouse
        throw bad('no_part', { name: live.instances.find((i) => i.id === dead.inst).name });
      }
      const name = cleanName(t.ref.s, 60);
      if (!l) {
        if (t.type === 'tangent') throw bad('tangent');
        for (const e of [b.a, b.b]) if (!known.has(endKey(out, e)) && !(t.type === 'planar' && flatEnd(out, e, builds))) throw bad('new_end');
        if (b.a.inst === b.b.inst) throw bad('same_part');
        added.push({ t, name });
        return;
      }
      if (t.type !== l.j.type) throw bad('kind_change', { name: l.j.name });
      const renamed = l.key !== refOf(t.ref);
      if (!renamed && sig(b) === sig(l.was)) { lines.set(t.n, { kind: 'joint', id: l.id }); return; }
      if (l.j.sub && locked(l.j.sub)) throw bad('sub', { name: l.j.name });
      if (bare(b) !== bare(l.was)) throw bad('ends_change');
      if (b.pair !== l.was.pair || b.inside !== l.was.inside || b.flip !== l.was.flip) throw bad('tangent');
      const j = out.joints.find((x) => x.id === l.id);
      if (!j) throw bad('no_part', { name: t.ref.s });
      if (renamed) { if (!name) throw bad('name'); j.name = name; jointNames.set(l.id, t.n); }
      for (const side of ['a', 'b']) if (!!b[side].center !== !!l.was[side].center) { if (b[side].center) j[side] = { ...j[side], center: true }; else { const { center: _c, ...rest } = j[side]; j[side] = rest; } }   // MW.1592: Center the faces
      if (b.level !== l.was.level) { if (b.level) j.level = true; else delete j.level; }
      setValues(out, j, b, l.was);
      lines.set(t.n, { kind: 'joint', id: l.id });
    });
  }
  if (errors.length) return fail();

  // -------- what the pattern, mirror and hole set lines say (read before any part leaves)
  const groupRef = (tk) => blocks.find((b) => refOf(b.ref) === refOf(tk))?.gid ?? [...gr].find(([, r]) => r.key === refOf(tk))?.[0] ?? null;
  const partOfRef = (tk) => textRef.get(refOf(tk)) ?? oldRef.get(refOf(tk)) ?? byRef.get(refOf(tk)) ?? null;
  for (const l of liveSets) l.was = SETS.readSetBody(live, l.tk, l, { find: (tk) => byRef.get(refOf(tk)) ?? null, group: (tk) => [...gr].find(([, r]) => r.key === refOf(tk))?.[0] ?? null, builds, world, stored: true });
  for (const t of setRows) {
    t.body = at(t.n, () => SETS.readSetBody(out, t.tk, t, { find: partOfRef, group: groupRef, builds, world }));
    const x = t.body;
    if (!x) continue;
    const named = [x.source, x.inst, x.repeat, x.path?.inst, x.plane?.inst];
    if (t.sub) named.push(...subMembers(live, x.source).map((i) => i.id));
    const dead = named.find((id) => id && goneParts.has(id));
    if (dead) errors.push({ line: t.n, key: 'asmtext.err.source_named', params: { name: live.instances.find((i) => i.id === dead).name, line: t.n } });
  }
  if (errors.length) return fail();

  // -------- the fixed (grounded) part, removals, additions
  for (const id of goneJoints) out.joints = out.joints.filter((j) => j.id !== id);
  for (const id of goneParts) {
    at(1, () => {
      const inst = live.instances.find((i) => i.id === id);
      if (removed.has(id) || !out.instances.some((i) => i.id === id)) return;
      if (inst.sub && locked(inst.sub)) throw bad('sub', { name: inst.name });
      if (out.instances.length === 1) throw bad('keep_one');
      A.removeInstance(out, id);
    });
  }
  if (!partLines.length && live.instances.length) errors.push({ line: 1, key: 'asmtext.err.keep_one' });
  if (errors.length) return fail();
  const fixedLines = partLines.filter((t) => t.fixed);
  const firstLive = live.instances[0]?.id;
  if (fixedLines.length > 1) errors.push({ line: fixedLines[1].n, key: 'asmtext.err.one_fixed' });
  else if (!fixedLines.length && !goneParts.has(firstLive)) errors.push({ line: partLines.find((t) => lines.get(t.n)?.id === firstLive)?.n || 1, key: 'asmtext.err.one_fixed' });
  else if (fixedLines.length) {
    const id = lines.get(fixedLines[0].n).id, n = out.instances.findIndex((i) => i.id === id);
    if (n > 0) { const [i] = out.instances.splice(n, 1); out.instances.unshift(i); }
  }
  for (const { t, name } of added) {
    at(t.n, () => {
      const b = t.body;
      const j = A.addJoint(out, t.type, b.a, b.b, { ...b.values, level: b.level });
      if (name) j.name = name;
      setValues(out, j, b, { values: {}, limits: {} });
      lines.set(t.n, { kind: 'joint', id: j.id });
    });
  }
  if (errors.length) return fail();
  const clash = out.joints.find((j) => jointNames.has(j.id) && out.joints.some((o) => o !== j && o.name === j.name));
  if (clash) errors.push({ line: jointNames.get(clash.id), key: 'asmtext.err.name_taken', params: { name: clash.name } });
  out.seq = Math.max(out.seq, nextSeq);
  if (errors.length) return fail();

  // -------- new and changed patterns, mirrors and hole sets
  let placed = null, holesChanged = false;
  const placedNow = () => placed || (placed = builds ? A.placeAll(out, builds).world : world);
  const backAt = (key, id, index) => { const list = out[key]; const n = list?.findIndex((x) => x.id === id) ?? -1; if (n > -1 && index > -1) list.splice(index, 0, ...list.splice(n, 1)); };
  for (const t of setRows) {
    const l = S.hit.get(t), x = t.body;
    at(t.n, () => {
      const name = cleanName(t.ref.s, 60);
      if (!name) throw bad('name');
      const renamed = l && l.key !== refOf(t.ref), same = l && jsonEq(x, l.was);
      const label = t.kind === 'mirror' && t.sub;   // M<n> only names the line
      if (same && (!renamed || label)) { lines.set(t.n, { kind: t.kind, id: l.id, sel: t.kind === 'pattern' ? x.source : t.kind === 'holes' ? x.inst : out.mirrors?.find((m) => m.id === l.id || m.set === l.id)?.copy }); return; }
      if (t.kind === 'pattern') {
        let p = l && out.patterns?.find((y) => y.id === l.id);
        if (p && x.kind === p.kind && x.source === p.source) {
          const ch = SETS.patternChanges(x, l.was);
          for (const k of Object.keys(ch)) if (p.expr?.[k] !== undefined) throw bad('formula', { name: k });
          PAT.editPattern(out, p.id, { ...ch, ...(renamed ? { name } : {}) });
        } else {
          const index = p ? out.patterns.indexOf(p) : -1;
          if (p) PAT.deletePattern(out, p.id);
          p = PAT.addPattern(out, x.source, { ...x, name });
          backAt('patterns', p.id, index);
        }
        lines.set(t.n, { kind: 'pattern', id: p.id, sel: p.source });
      } else if (t.kind === 'mirror') {
        const m = l && out.mirrors?.find((y) => (t.sub ? y.set === l.id : y.id === l.id));
        if (same) {   // renamed only: the copy takes the name
          out.instances.find((i) => i.id === m.copy).name = name;
          lines.set(t.n, { kind: 'mirror', id: m.id, sel: m.copy });
          return;
        }
        const index = m ? out.mirrors.indexOf(m) : -1, hidden = m && out.instances.find((i) => i.id === m.copy)?.hidden;
        if (m) { if (t.sub) MI.deleteMirrorSet(out, l.id); else MI.deleteMirror(out, m.id); }
        const made = SETS.addMirrorFrom(out, t.sub || x.mode === 'copy' ? ready() : builds, x, t.sub ? null : name);
        if (t.sub) lines.set(t.n, { kind: 'mirror', id: made.id, sel: made.mirrors[0].copy });
        else {
          backAt('mirrors', made.id, index);
          if (hidden) out.instances.find((i) => i.id === made.copy).hidden = true;
          lines.set(t.n, { kind: 'mirror', id: made.id, sel: made.copy });
        }
      } else {
        let h = l && out.holeSets?.find((y) => y.id === l.id);
        if (h && x.inst === h.inst && x.repeat === (h.repeat?.source ?? null)) {
          if (!same) { SETS.changeHoles(out, ready(), placedNow(), h, x, l.was); holesChanged = true; }
          if (renamed) h.name = name;
        } else {
          const index = h ? out.holeSets.indexOf(h) : -1;
          if (h) HS.deleteHoleSet(out, h.id);
          h = SETS.addHoles(out, ready(), placedNow(), x, name);
          placed = null;
          backAt('holeSets', h.id, index);
        }
        lines.set(t.n, { kind: 'holes', id: h.id, sel: h.inst });
      }
    });
  }
  if (errors.length) return fail();
  if (holesChanged) HS.syncHoleSets(out, builds, placedNow());

  const before = clone({ ...live, parts: {}, codeNotes: undefined });
  const changed = !jsonEq(before, clone({ ...out, parts: {}, codeNotes: undefined })) || !jsonEq(Object.keys(live.parts), Object.keys(out.parts));
  const notes = notesOf(rows, lines), had = live.codeNotes || null;
  const notesChanged = !jsonEq(notes, had);
  if (notesChanged) { if (notes) out.codeNotes = notes; else delete out.codeNotes; }
  // the assembly's own reader has the last word: text never makes a file PartCraft would refuse
  if (changed) {
    const reads = (a) => { try { A.readAssembly(A.toJSON(a)); return null; } catch (e) { return e; } };
    const e = reads(out);
    if (e && !reads(live)) at(1, () => { throw e; });
  }
  if (errors.length) return fail();
  return { errors: [], asm: out, changed, notesChanged, lines };
}

/** MW.1592: a flat face of a built part, by itself: a planar joint may be typed on it (Flush pasted into an assembly). */
function flatEnd(asm, end, builds) {
  const inst = asm.instances.find((i) => i.id === end.inst), build = inst && builds?.get(inst.part);
  if (!build || !['face', 'base', 'ref'].includes(end.plane?.kind)) return false;
  try { A.mateFrame(end, build, asm.parts[inst.part].part); return true; } catch { return false; }
}

/** The values and limits a joint line changes, checked as the Properties boxes check them. */
function setValues(asm, j, body, was) {
  const changedKeys = new Set();
  for (const [k, v] of Object.entries(body.values)) {
    if (k in was.values && was.values[k] === v) continue;
    if (j.expr?.[k] !== undefined) throw bad('formula', { name: k });
    if (isDriven(asm, j.id, k)) throw bad('driven', { name: k });
    if (v || k === 'angle' || k === 'offset') j[k] = v; else delete j[k];
    changedKeys.add(k);
  }
  if (!jsonEq(body.limits, was.limits)) {
    const dof = A.dofOf(j), keys = Object.keys(body.limits).filter((k) => dof.includes(k));
    if (keys.length !== Object.keys(body.limits).length) throw bad('limit_name', { word: Object.keys(body.limits).join(' ') });
    for (const k of keys) if (!jsonEq(body.limits[k], was.limits[k])) changedKeys.add(k);
    // an untouched limit keeps its stored numbers
    const m = Object.fromEntries(keys.map((k) => [k, jsonEq(body.limits[k], was.limits[k]) ? { ...A.limitOf(j, k) } : body.limits[k]]));
    const next = !keys.length ? null : dof.length === 1 && keys[0] === dof[0] ? m[dof[0]] : m;
    if (next) j.limits = A.readLimits(next, j.type); else delete j.limits;
  }
  for (const k of changedKeys) {
    const L = A.limitOf(j, k), v = j[k] || 0;
    if (L && (v < L.min - 1e-9 || v > L.max + 1e-9)) throw bad('limit_broken', { name: k, value: num(v), min: num(L.min), max: num(L.max) });
  }
}
