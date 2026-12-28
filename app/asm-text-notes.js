/* SPDX-License-Identifier: Apache-2.0 */
/**
 * asm-text-notes.js — 0.16 MW.1425: the comments a person writes in an assembly's Code view, as kept in the assembly file
 * (`codeNotes`: { <id of what the line stands for: placed part, joint, pattern, mirror, hole set, sub-assembly (its `end sub`: id/end) | "\nend">: { lead: [line], trail?: "# …" } }). No file version: an older PartCraft
 * ignores the key. Only comment and blank lines are read back.
 */
const CTRL = /[\u0000-\u0008\u000a-\u001f\u007f]/g;
const clean = (s) => String(s ?? '').replace(CTRL, '').slice(0, 2000);
const comment = (s) => { const x = clean(s); return !x.trim() || x.trim().startsWith('#') ? x : null; };

export function readAsmCodeNotes(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = [];
  for (const [k, v] of Object.entries(raw).slice(0, 5000)) {
    if (!/^([ijamh]\d{1,9}|ms\d{1,9}|g\d{1,9}(\/end)?|\nend)$/.test(k) || !v || typeof v !== 'object') continue;
    const lead = (Array.isArray(v.lead) ? v.lead : []).slice(0, 500).map(comment).filter((x) => x !== null);
    const trail = typeof v.trail === 'string' ? comment(v.trail) : null;
    if (lead.length || trail) out.push([k, { lead, ...(trail ? { trail } : {}) }]);
  }
  return out.length ? Object.fromEntries(out) : null;
}
