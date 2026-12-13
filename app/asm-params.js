/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-params.js — the shared parameter file in an assembly (0.14 MW.556 lane 1; DOM-free).
 *
 *   An assembly keeps a copy of every placed part, and a part may link a shared parameter file (params.shared, MW.227).
 *   Here the parts of one assembly that link the same file (by its name) are updated together: the file is read once,
 *   by params-share.js (the only reader of the untrusted text), and each part takes it under its own link id.
 *
 *   sharedFiles(asm)                 → [{ name, pids: [part ids], count }] one entry per linked file name
 *   planUpdate(asm, name, text)      → { ok, name, shared: Map(pid → shared), changes: [{ name, was, now }], parts: [pid], bad } | { ok: false, error }
 *   applyUpdate(asm, plan)           → { rebuilt: [pid], errors } puts the file in each part and applies its equations (caller makes one undo step)
 */
import { readSharedText, textHash } from './params-share.js';
import { allVars, evaluateVars } from './params.js';
import { applyPartParams } from './params-part.js';
import { formatNumber } from './expr.js';

/** The files the placed parts link, by file name; a part no instance uses is not counted. */
export function sharedFiles(asm) {
  const used = new Set((asm?.instances || []).map((i) => i.part));
  const by = new Map();
  for (const [pid, p] of Object.entries(asm?.parts || {})) {
    const s = p.part?.params?.shared;
    if (!s || !used.has(pid)) continue;
    if (!by.has(s.name)) by.set(s.name, { name: s.name, pids: [] });
    by.get(s.name).pids.push(pid);
  }
  return [...by.values()].map((f) => ({ ...f, count: f.pids.length }));
}

/** The value of each shared name a part uses, as text: "was" and "now" for the status line. */
const valueOf = (params, name) => { const v = evaluateVars(params).values.get(name); return v === undefined ? '' : formatNumber(v); };

export function planUpdate(asm, name, text) {
  const file = sharedFiles(asm).find((f) => f.name === name);
  if (!file) return { ok: false, error: 'none' };
  const shared = new Map(), changes = new Map(), parts = [];
  let bad = [];
  for (const pid of file.pids) {
    const params = asm.parts[pid].part.params;
    const r = readSharedText(text, name, params.shared.id);
    if (!r.ok) return { ok: false, error: r.error, bad: r.bad };
    if (!bad.length) bad = r.bad;
    if (r.shared.hash === params.shared.hash) continue;
    shared.set(pid, r.shared);
    parts.push(pid);
    const trial = { ...params, shared: r.shared };
    for (const v of allVars(trial)) {
      const was = valueOf(params, v.name), now = valueOf(trial, v.name);
      if (was !== now) { if (!changes.has(v.name)) changes.set(v.name, { name: v.name, was, now }); }
    }
  }
  return { ok: true, name, shared, changes: [...changes.values()], parts, bad, hash: textHash(text) };
}

export function applyUpdate(asm, plan) {
  const rebuilt = [], errors = [];
  for (const pid of plan.parts) {
    const part = asm.parts[pid].part;
    part.params = { ...part.params, shared: plan.shared.get(pid) };
    const res = applyPartParams(part);
    if (res.errors?.length) errors.push(...res.errors.map((e) => ({ pid, ...e })));
    // a new object: the assembly builds this part again
    asm.parts[pid].part = JSON.parse(JSON.stringify(part));
    rebuilt.push(pid);
  }
  return { rebuilt, errors };
}
