/* SPDX-License-Identifier: Apache-2.0 */
/** cable-parts-ui.js — 0.15 MW.650: the Properties rows and read-outs of the cable channel and the cable chain, with the chain's rolling view (a drawing only). */
import { t } from './i18n.js';
import { HARDWARE_DEFAULTS, CLIP_BASES } from './hardware.js';
import { CABLE_FITTINGS, channelPlan, lidFacts, chainFacts, chainPose } from './cable-parts.js';
import { loadLists } from './print-lists.js';

/** Where the rolling view's slider stands, per feature (the panel is drawn again after each change). */
const rollAt = new Map();
const R = (v) => String(+Number(v).toFixed(3));

/** The Kind box chose a cable kind: take that kind's own starting sizes (the other kinds use the same names for other things). */
export function cableSwitch(g, part) {
  const keep = { kind: g.kind, plane: g.plane, at: g.at, angle: g.angle, reverse: g.reverse, name: g.name, id: g.id, type: g.type };
  delete g.followClearance;
  Object.assign(g, HARDWARE_DEFAULTS.hardware(g.kind), keep);
  if (g.kind === 'cablechain' && part.printClearance !== undefined) Object.assign(g, { followClearance: true, clearance: part.printClearance });
}

/** The choices above the numbers. `h` = the panel's { field, selectInput, check, set, part }. */
export function cableRows(f, grid, { field, selectInput, check, set, part }) {
  const choose = (label, list, cur, fn) => grid.push(...field(label, selectInput(list, cur, (v) => set(t('hardware.undo.choice'), (g) => fn(g, v)))));
  if (f.kind === 'cablechain') {
    grid.push(check(t('hardware.ui.chainfollow'), f.followClearance === true, (v) => set(t('hardware.undo.choice'), (g) => {
      if (v) { g.followClearance = true; const c = part.printClearance; if (c !== undefined) g.clearance = c; } else delete g.followClearance;
    })));
    return;
  }
  choose(t('hardware.ui.fitting'), CABLE_FITTINGS.map((x) => [x, t('hardware.ui.fitting.' + x)]), f.fitting, (g, v) => { g.fitting = v; });
  choose(t('hardware.ui.basestyle'), CLIP_BASES.map((x) => [x, t('hardware.ui.basestyle.' + (x === 'screw' ? 'holes' : x))]), f.baseStyle, (g, v) => { g.baseStyle = v; });
  grid.push(check(t('hardware.ui.lid'), f.lid !== false, (v) => set(t('hardware.undo.choice'), (g) => { g.lid = v; })));
  const printers = loadLists().printers;
  if (printers.length) {
    const cur = printers.find((p) => Math.max(p.bed[0], p.bed[1]) === f.bed);
    choose(t('hardware.ui.bedfrom'), [['', t('hardware.ui.bedfrom.typed')], ...printers.map((p) => [p.name, p.name])], cur ? cur.name : '',
      (g, v) => { const p = printers.find((x) => x.name === v); if (p) g.bed = Math.max(p.bed[0], p.bed[1]); });
  }
}

/** The read-outs under the numbers. */
export function cableNotes(f, { el }) {
  const out = [], note = (text, data, cls = 'pc-note') => out.push(el('p', { className: cls, ...(data ? { dataset: data } : {}) }, text));
  if (f.kind === 'cablechannel') {
    const p = channelPlan(f);
    if (f.fitting === 'straight') note(t('hardware.ui.facts.channel_straight', { n: p.n, len: R(p.L), tongue: R(f.tongue), bed: R(f.bed) }), { channelPieces: String(p.n), channelLength: String(p.L) });
    else note(t('hardware.ui.facts.channel_piece', { len: R(f.length) }), { channelPieces: '1' });
    if (f.lid !== false) {
      const L = lidFacts(f), v = { y: R(L.deflection), e: R(L.strain), a: R(f.allow) };
      const data = { lidStrain: String(L.strain), lidOver: L.over ? '1' : '0' };
      if (f.allow > 0) note(t(L.over ? 'hardware.ui.lid_over' : 'hardware.ui.lid_ok', v), data, L.over ? 'pc-note is-bad' : 'pc-note');
      else note(t('hardware.ui.lid_none', v), data);
    }
    note(t('hardware.ui.channel_note'));
    return out;
  }
  const F = chainFacts(f);
  note(t('hardware.ui.facts.chain', { n: f.links, pitch: R(F.pitch), len: R(F.length), w: R(F.width), h: R(F.Ho), turn: R(F.turn), gap: R(f.clearance) }), { chainLength: String(F.length), chainGap: String(f.clearance) });
  out.push(...rollView(f, F, el));
  note(t('hardware.ui.chain_note'));
  return out;
}

/** The side view of the chain over its bend, with a slider that moves the bend along it. Not a motion study. */
function rollView(f, F, el) {
  const NS = 'http://www.w3.org/2000/svg', half = F.Ho / 2;
  const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  let x0 = 0, x1 = F.pitch, y0 = 0, y1 = 0;
  for (let i = 0; i <= 24; i++) {
    for (const j of chainPose(f, F.rollMax * i / 24)) {
      for (const [x, y] of [[j.x, j.y], [j.x + F.pitch * Math.cos(j.a), j.y + F.pitch * Math.sin(j.a)]]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
  }
  const svg = svgEl('svg', { viewBox: [x0 - F.Ho, -y1 - F.Ho, x1 - x0 + 2 * F.Ho, y1 - y0 + 2 * F.Ho].join(' '), width: '100%', height: '150', role: 'img', 'aria-label': t('hardware.ui.chain_view') });
  svg.dataset.chainView = '';
  const links = Array.from({ length: f.links }, () => svgEl('rect', { x: -half, y: -half, width: F.pitch + F.Ho, height: F.Ho, rx: half, fill: 'none', stroke: 'currentColor', 'stroke-width': Math.max(0.6, F.Ho / 14) }));
  svg.append(...links);
  const draw = (s) => {
    const pose = chainPose(f, s);
    pose.forEach((j, i) => links[i].setAttribute('transform', `translate(${j.x} ${-j.y}) rotate(${-j.a * 180 / Math.PI})`));
    const end = pose[pose.length - 1];
    svg.dataset.chainEnd = [end.x, end.y, end.a * 180 / Math.PI].map(R).join(',');
  };
  const at = Math.min(F.rollMax, Math.max(0, rollAt.get(f.id) ?? F.rollMax / 2));
  const slider = el('input', { type: 'range', className: 'span pc-range', min: '0', max: String(F.rollMax), step: String(F.rollMax / 200 || 1), value: String(at), 'aria-label': t('hardware.ui.chain_roll'), dataset: { chainRoll: '' } });
  slider.addEventListener('input', () => { rollAt.set(f.id, Number(slider.value)); draw(Number(slider.value)); });
  draw(at);
  return [el('p', { className: 'pc-props-sub' }, t('hardware.ui.chain_roll')), svg, slider];
}
