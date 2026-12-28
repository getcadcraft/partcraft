/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-sub-read.js — sub-assembly records as data (0.12 ORS4.4): who belongs to which group, the rigid ties, and reading them from a file.
 * Free of assembly.js on purpose (assembly.js imports this file). The editing lives in asm-sub.js, which describes the whole format.
 */
import { t } from './i18n.js';
import { cleanTalk } from './part-talk.js';   // 0.16 MW.1502
import { readRecipe } from './asm-gen-read.js';   // 0.16 MW.1669

export const MAX_SUBS = 2000, MAX_SUB_DEPTH = 12;

export const subById = (asm, id) => (asm.subs || []).find((g) => g.id === id) || null;

/** A group and every group inside it → Set of group ids. */
export function subTree(asm, gid) {
  const out = new Set([gid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const g of asm.subs || []) if (g.parent && out.has(g.parent) && !out.has(g.id)) { out.add(g.id); grew = true; }
  }
  return out;
}
/** The parts (instances) of a sub-assembly, those of the sub-assemblies inside it too, in the assembly's own order. */
export function subMembers(asm, gid) {
  const tree = subTree(asm, gid);
  return asm.instances.filter((i) => i.sub && tree.has(i.sub));
}
/** The outermost group a group is in. */
export function topSub(asm, gid) {
  let g = subById(asm, gid);
  for (let n = 0; g?.parent && n < MAX_SUB_DEPTH + 1; n++) g = subById(asm, g.parent);
  return g;
}
/** The groups from the outermost to a group → [group]. */
export function subPath(asm, gid) {
  const out = [];
  for (let g = subById(asm, gid), n = 0; g && n <= MAX_SUB_DEPTH; g = g.parent ? subById(asm, g.parent) : null, n++) out.unshift(g);
  return out;
}

/**
 * The rigid ties of every sub-assembly: a part no joint of its own sub-assembly reaches from that sub-assembly's first part keeps its
 * place beside it. → [{ id: 'tie:<group>:<inst>', a: root inst, b: tied inst, rel: matrix taking b's frame into a's, sub }]
 */
export function subTies(asm) {
  const out = [];
  if (!asm.subs?.length) return out;
  const have = new Set(asm.instances.map((i) => i.id));
  for (const g of asm.subs) for (const [id, rel] of Object.entries(g.ties || {})) if (id !== g.root && have.has(id) && have.has(g.root)) out.push({ id: 'tie:' + g.id + ':' + id, a: g.root, b: id, rel, sub: g.id });
  return out;
}

/** Sub-assembly records from a file (untrusted). Instances and joints naming a group that is not listed are refused. → [records] */
export function readSubs(raw, asm, take) {
  if (raw === undefined || raw === null) {
    if (asm.instances.some((i) => i.sub) || asm.joints.some((j) => j.sub)) throw new Error(t('asm.sub.err.file'));
    return [];
  }
  const bad = () => { throw new Error(t('asm.sub.err.file')); };
  if (!Array.isArray(raw) || raw.length > MAX_SUBS) bad();
  const str = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, max);
  const insts = new Set(asm.instances.map((i) => i.id));
  const out = raw.map((g) => {
    if (!g || typeof g !== 'object') bad();
    return { id: take(g.id, /^g\d{1,9}$/), name: str(g.name, 80) || g.id, parent: g.parent ?? null, root: g.root, ties: {}, source: { name: str(g.source?.name, 120), hash: str(g.source?.hash, 32) }, map: { insts: {}, joints: {}, subs: {} }, raw: g };
  });
  const ids = new Set(out.map((g) => g.id));
  for (const g of out) {
    const r = g.raw;
    delete g.raw;
    if (g.parent !== null && (!ids.has(g.parent) || g.parent === g.id)) bad();
    { const tk = r.talk ? cleanTalk(r.talk) : null; if (tk) g.talk = tk; }   // 0.16 MW.1502: the conversation its file kept
    { const gen = r.gen ? readRecipe(r.gen) : null; if (gen) g.gen = gen; }   // 0.16 MW.1669: the script that built it
    if (r.bomOne === true) g.bomOne = true;   // 0.14 MW.373: listed as one item / left out of the parts list (no version change)
    if (r.bomOut === true) g.bomOut = true;
    if (typeof r.bomNumber === 'string' && r.bomNumber.trim()) g.bomNumber = str(r.bomNumber, 40).trim();   // 0.15 MW.373: its own part number as one item
    if (r.source?.linked === true) { g.source.linked = true; g.source.file = str(r.source.file, 200); }
    for (const [from, to] of Object.entries(r.ties || {})) {
      if (!insts.has(from) || !Array.isArray(to) || to.length !== 16 || !to.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9)) bad();
      g.ties[from] = [...to];
    }
    for (const kind of ['insts', 'joints', 'subs']) for (const [from, to] of Object.entries(r.map?.[kind] || {})) if (/^[ijg]\d{1,9}$/.test(from) && typeof to === 'string' && /^[ijg]\d{1,9}$/.test(to)) g.map[kind][from] = to;
  }
  const byId = new Map(out.map((g) => [g.id, g]));
  for (const g of out) { let p = g.parent, n = 0; while (p) { if (++n > MAX_SUB_DEPTH) bad(); p = byId.get(p).parent; } }
  for (const x of [...asm.instances, ...asm.joints]) if (x.sub !== undefined && !byId.has(x.sub)) bad();
  const probe = { instances: asm.instances, subs: out };
  for (const g of out) {
    const members = new Set(subMembers(probe, g.id).map((i) => i.id));
    if (!members.has(g.root) || Object.keys(g.ties).some((k) => !members.has(k))) bad();
  }
  return out;
}

const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
/** Inverse of a rigid (rotation + translation) column-major matrix. */
const inv = (m) => [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0,
  -(m[0] * m[12] + m[1] * m[13] + m[2] * m[14]), -(m[4] * m[12] + m[5] * m[13] + m[6] * m[14]), -(m[8] * m[12] + m[9] * m[13] + m[10] * m[14]), 1];

/** 0.15 MW.765: empty sub-assemblies (a name and a place in the structure, no parts yet). A bad entry is dropped; an older reader
 *  ignores the whole key. → [{ id, name, parent: a sub-assembly id | null }] */
export function readEmptySubs(raw, asm, take) {
  if (!Array.isArray(raw)) return [];
  const real = new Set((asm.subs || []).map((g) => g.id)), out = [];
  for (const e of raw.slice(0, MAX_SUBS)) {
    if (!e || typeof e !== 'object' || !/^g\d{1,9}$/.test(e.id) || real.has(e.id) || out.some((x) => x.id === e.id)) continue;
    const name = String(e.name ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80);
    out.push({ id: take(e.id, /^g\d{1,9}$/), name: name || e.id, parent: real.has(e.parent) ? e.parent : null });
  }
  return out;
}

/** Instances taken out of the assembly (after they left asm.instances): ties and first parts put right, empty groups removed. */
export function dropFromSubs(asm) {
  if (!asm.subs) return;
  const have = new Set(asm.instances.map((i) => i.id));
  for (let changed = true; changed;) {
    changed = false;
    for (const g of [...asm.subs]) {
      const members = subMembers(asm, g.id);
      if (!members.length) {
        asm.subs = asm.subs.filter((x) => x !== g);
        for (const o of asm.subs) if (o.parent === g.id) o.parent = g.parent;
        for (const e of asm.emptySubs || []) if (e.parent === g.id) e.parent = g.parent;   // 0.15 MW.765
        changed = true;
      }
    }
  }
  for (const g of asm.subs) {
    for (const id of Object.keys(g.ties)) if (!have.has(id)) delete g.ties[id];
    if (!have.has(g.root)) {
      const members = subMembers(asm, g.id);
      const root = members.find((i) => g.ties[i.id]) || members[0];
      const base = g.ties[root.id];
      const ties = {};
      // ties are measured from the first part: measure them again from the new one (a tie it cannot be measured for is dropped)
      if (base) for (const [id, rel] of Object.entries(g.ties)) if (id !== root.id) ties[id] = mul(inv(base), rel);
      g.root = root.id; g.ties = ties;
    }
    for (const kind of ['insts']) for (const [from, to] of Object.entries(g.map?.[kind] || {})) if (!have.has(to)) delete g.map[kind][from];
  }
  if (!asm.subs.length) delete asm.subs;
}
