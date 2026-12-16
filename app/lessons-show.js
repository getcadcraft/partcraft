/* SPDX-License-Identifier: Apache-2.0 */
/**
 * lessons-show.js — PartCraft's "Show me" targets (MW.780) for the running lesson step. The shell draws the pointer
 * (assets/js/lessons-pointer.js); this only says where. It may switch to the Design workspace; it never clicks a tool or changes the part.
 *
 *   partShowMe(tr) → { has(current), find(current) → { el } | { point } | { say } }
 */
import { LESSON_POINTS, LESSON_SHOW } from './lessons-data.js';

const GRID = 22;

/** Looks at the view on a grid: every point where the view itself is on top (not a panel), with what picking finds there. */
function samples(view) {
  const r = view.canvas.getBoundingClientRect(), out = [];
  if (!r.width || !r.height) return out;
  const stage = view.canvas.parentElement;
  for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
    const x = r.left + (i + 0.5) * r.width / GRID, y = r.top + (j + 0.5) * r.height / GRID;
    const top = document.elementFromPoint(x, y);
    if (!top || !stage.contains(top) || top.closest('button, select, input, [role="menu"], [role="toolbar"]')) { out.push({ i, j, x, y, covered: true }); continue; }
    out.push({ i, j, x, y, hit: view.pickAt(x, y, { planes: false }) });
  }
  return out;
}

/** A point in the largest flat face on screen: of its samples, the one nearest their middle. */
export function facePoint(view) {
  const faces = new Map();
  for (const s of samples(view)) {
    const h = s.hit;
    if (h?.kind !== 'face') continue;
    const key = h.face !== undefined ? 'f' + h.face : 'g' + h.group;
    const f = faces.get(key) || faces.set(key, { at: [], n: h.normal, flat: true }).get(key);
    if (f.n.some((v, k) => Math.abs(v - h.normal[k]) > 1e-6)) f.flat = false;
    f.at.push(s);
  }
  const best = [...faces.values()].sort((a, b) => Number(b.flat) - Number(a.flat) || b.at.length - a.at.length)[0];
  if (!best) return null;
  const cx = best.at.reduce((t, s) => t + s.x, 0) / best.at.length, cy = best.at.reduce((t, s) => t + s.y, 0) / best.at.length;
  const s = best.at.reduce((a, b) => (Math.hypot(a.x - cx, a.y - cy) <= Math.hypot(b.x - cx, b.y - cy) ? a : b));
  return { x: s.x, y: s.y };
}

/** A point on an edge: between two neighbouring samples that see different things, the pick lands on the edge between them. */
export function edgePoint(view) {
  const all = samples(view), at = new Map(all.map((s) => [s.i + ',' + s.j, s]));
  const keyOf = (s) => (s?.hit?.kind === 'face' ? 'f' + (s.hit.face ?? s.hit.group) : s?.hit?.kind || '');
  const r = view.canvas.getBoundingClientRect(), mx = r.left + r.width / 2, my = r.top + r.height / 2;
  const near = all.slice().sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my));
  for (const a of near) {
    if (a.covered) continue;
    if (a.hit?.kind === 'edge') return { x: a.x, y: a.y };
    for (const b of [at.get((a.i + 1) + ',' + a.j), at.get(a.i + ',' + (a.j + 1))]) {
      if (!b || b.covered || keyOf(a) === keyOf(b)) continue;
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 3);
      for (let k = 1; k < steps; k++) {
        const x = a.x + (b.x - a.x) * k / steps, y = a.y + (b.y - a.y) * k / steps;
        if (view.pickAt(x, y, { planes: false })?.kind === 'edge') return { x, y };
      }
    }
  }
  return null;
}

const tool = (cmd) => document.querySelector(`.pc-tools [data-cmd="${cmd}"]`);

/** The first selector that is there and enabled; a face button in the panel only exists once a face is picked. */
function firstOf(sels) {
  for (const s of sels) { const el = document.querySelector(s); if (el && !el.disabled && !el.hidden) return el; }
  return null;
}

export function partShowMe(tr) {
  const keyOf = (cur) => cur.lesson + '/' + cur.step;

  function featureField(pc, type, label) {
    const f = [...(pc.part?.features || [])].reverse().find((x) => x.type === type && !x.suppressed);
    if (!f) return { say: tr('pc.lesson.show.none') };
    if (!(pc.sel?.kind === 'feature' && pc.sel.id === f.id)) {
      const row = document.querySelector(`[data-tree] [data-id="${CSS.escape(String(f.id))}"]`);
      return row ? { el: row, say: tr('pc.lesson.show.select') } : { say: tr('pc.lesson.show.select') };
    }
    const want = tr(label);
    const lab = [...document.querySelectorAll('[data-props] label')].find((l) => l.textContent.trim() === want);
    const input = lab && (lab.control || lab.querySelector('input'));
    return input ? { el: input } : { say: tr('pc.lesson.show.select') };
  }

  // nothing solid yet (the earlier steps were skipped): "fit the view and click a side" would be wrong advice
  const noSolid = (pc) => !(pc.part?.features || []).some((f) => !f.suppressed && !['sketch', 'plane', 'axis', 'point'].includes(f.type));

  async function find(cur) {
    const pc = window.partcraft, key = keyOf(cur), rule = LESSON_SHOW[key], points = LESSON_POINTS[key];
    if (!pc || (!rule && !points)) return null;
    if (pc.workspace !== 'design') pc.setWorkspace('design');
    // somewhere else than the part: the way back (or on) is what to press
    const sketching = cur.step === 'sketch' || (cur.step === 'solid' && !(pc.part?.features || []).some((f) => f.type === 'sketch'));
    if (pc.mode === 'sketch') {
      const sk = (pc.part?.features || []).find((f) => f.id === pc.editing)?.sketch;
      const drawn = !!sk && (sk.entities || []).length > 0;
      if (sketching && !drawn) return { el: tool('tool-rect'), say: tr('pc.lesson.show.draw') };
      return { el: tool('exit-sketch'), say: tr('pc.lesson.show.finish') };
    }
    if (pc.mode === 'drawing') return { el: tool('dr-back'), say: tr('pc.lesson.show.back') };
    if (pc.mode === 'pick') return { el: tool('pick-done'), say: tr('pc.lesson.show.back') };
    if (pc.mode === 'assembly') return { el: tool('asm-back'), say: tr('pc.lesson.show.back') };
    // a solid needs a sketch first; once one is there the next press is Extrude, not another sketch
    if (cur.step === 'solid') { const el = tool(sketching ? 'sketch' : 'extrude'); if (el) return { el }; }
    // Hole works on a picked face: its button is in the face's panel, so without one the face comes first
    if (cur.step === 'hole') {
      const el = firstOf(['[data-face-action="hole"]']);
      if (el) return { el };
      const point = facePoint(pc.view);
      return point ? { point, say: tr('pc.lesson.show.pickface') } : { say: tr('pc.lesson.show.' + (noSolid(pc) ? 'none' : 'face')) };
    }
    if (rule?.view) {
      const point = rule.view === 'face' ? facePoint(pc.view) : edgePoint(pc.view);
      return point ? { point } : { say: tr('pc.lesson.show.' + (noSolid(pc) ? 'none' : rule.view)) };
    }
    if (rule?.feature) return featureField(pc, rule.feature, rule.label);
    const el = firstOf(rule?.buttons || points);
    return el ? { el } : null;
  }

  return { has: (cur) => !!(LESSON_SHOW[keyOf(cur)] || LESSON_POINTS[keyOf(cur)]), find };
}
