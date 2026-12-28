/* SPDX-License-Identifier: Apache-2.0 */
/** cable-parts-ui.js — 0.15 MW.650: the Properties rows and read-outs of the cable channel and the cable chain, with the chain's rolling view (a drawing only). */
import { t } from './i18n.js';
import { HARDWARE_DEFAULTS, CLIP_BASES, SCREWS } from './hardware.js';
import { CABLE_FITTINGS, channelPlan, lidFacts, chainFacts, chainPose, endFacts, chainEnded, CHAIN_ENDS, CHAIN_END_SCREWS, CHAIN_END_DEFAULTS } from './cable-parts.js';
import { loadLists } from './print-lists.js';
import { PATH_DEFAULT, PATH_DIRS, PATH_PLACES, CHANNEL_MAX_ROWS, rollOf, pathOf, pathPieces, pathPlanar, leastRadius } from './cable-path.js';   // 0.16 MW.1629
import { channelWords as cw } from './cable-path-words.js';

/** Where the rolling view's slider stands, per feature (the panel is drawn again after each change). */
const rollAt = new Map();
const R = (v) => String(+Number(v).toFixed(3));

/** The Kind box chose a cable kind: take that kind's own starting sizes (the other kinds use the same names for other things). */
export function cableSwitch(g, part) {
  const keep = { kind: g.kind, plane: g.plane, at: g.at, angle: g.angle, reverse: g.reverse, name: g.name, id: g.id, type: g.type };
  delete g.followClearance;
  for (const k of ['ends', ...Object.keys(CHAIN_END_DEFAULTS)]) delete g[k];   // MW.1459
  Object.assign(g, HARDWARE_DEFAULTS.hardware(g.kind), keep);
  if (g.kind === 'cablechain' && part.printClearance !== undefined) Object.assign(g, { followClearance: true, clearance: part.printClearance });
}

/** The choices above the numbers. `h` = the panel's { field, selectInput, check, set, part }. */
export function cableRows(f, grid, { el, field, selectInput, numInput, check, set, part }) {
  const choose = (label, list, cur, fn) => grid.push(...field(label, selectInput(list, cur, (v) => set(t('hardware.undo.choice'), (g) => fn(g, v)))));
  if (f.kind === 'cablechain') {
    grid.push(check(t('hardware.ui.chainfollow'), f.followClearance === true, (v) => set(t('hardware.undo.choice'), (g) => {
      if (v) { g.followClearance = true; const c = part.printClearance; if (c !== undefined) g.clearance = c; } else delete g.followClearance;
    })));
    // 0.16 MW.1459: end brackets; their fields are on the feature only while there are brackets
    choose(t('hardware.ui.chain_ends'), CHAIN_ENDS.map((x) => [x, t('hardware.ui.chain_ends.' + x)]), f.ends || 'none', (g, v) => {
      if (v === 'none') { for (const k of ['ends', ...Object.keys(CHAIN_END_DEFAULTS)]) delete g[k]; return; }
      for (const [k, d] of Object.entries(CHAIN_END_DEFAULTS)) g[k] ??= d;
      g.ends = v;
    });
    if (chainEnded(f)) {
      choose(t('hardware.ui.chain_endscrew'), CHAIN_END_SCREWS.map((x) => [x, x]), f.endScrew, (g, v) => { g.endScrew = v; });
      grid.push(check(t('hardware.ui.chain_endcover'), f.endCover === true, (v) => set(t('hardware.undo.choice'), (g) => { g.endCover = v; })));
    }
    return;
  }
  choose(t('hardware.ui.fitting'), CABLE_FITTINGS.map((x) => [x, cw('hardware.ui.fitting.' + x)]), f.fitting, (g, v) => {
    g.fitting = v;
    if (v === 'path') g.path ??= PATH_DEFAULT.map((r) => ({ ...r }));
    else { delete g.path; delete g.pathLid; }
  });
  choose(t('hardware.ui.basestyle'), CLIP_BASES.map((x) => [x, t('hardware.ui.basestyle.' + (x === 'screw' ? 'holes' : x))]), f.baseStyle, (g, v) => { g.baseStyle = v; });
  grid.push(check(t('hardware.ui.lid'), f.lid !== false, (v) => set(t('hardware.undo.choice'), (g) => { g.lid = v; })));
  const printers = loadLists().printers;
  if (printers.length) {
    const cur = printers.find((p) => Math.max(p.bed[0], p.bed[1]) === f.bed);
    choose(t('hardware.ui.bedfrom'), [['', t('hardware.ui.bedfrom.typed')], ...printers.map((p) => [p.name, p.name])], cur ? cur.name : '',
      (g, v) => { const p = printers.find((x) => x.name === v); if (p) g.bed = Math.max(p.bed[0], p.bed[1]); });
  }
  if (f.fitting === 'path') {   // 0.16 MW.1629
    if (f.lid !== false) choose(cw('hardware.ui.path.lid'), PATH_PLACES.map((x) => [x, cw('hardware.ui.path.lid.' + x)]), f.pathLid || 'beside', (g, v) => { if (v === 'on') g.pathLid = 'on'; else delete g.pathLid; });
    grid.push(pathTable(f, { el, selectInput, numInput, set }));
  }
}

/** The path's rows: leg, bend, radius and direction of each, with add, remove and move. Numbers only. */
function pathTable(f, { el, selectInput, numInput, set }) {
  const rows = Array.isArray(f.path) ? f.path : [];
  const change = (fn) => set(t('hardware.undo.size'), (g) => { const next = (g.path || []).map((r) => ({ ...r })); fn(next); g.path = next; });
  const box = el('div', { className: 'span pc-path', dataset: { channelPath: String(rows.length) } }, el('p', { className: 'pc-props-sub' }, cw('hardware.ui.path.title')));
  const cell = (label, input) => el('label', { style: 'display:flex;flex-direction:column;gap:.1rem;min-width:0;font-size:.8em' }, el('span', {}, label), input);
  const num = (i, key, max, label) => {
    const n = numInput(rows[i][key], (v) => change((next) => { next[i][key] = v; }), { min: 0, max, kind: key === 'angle' ? 'angle' : 'length' });
    n.dataset.pathCell = key; n.setAttribute('aria-label', cw(label, { n: i + 1 })); n.style.minWidth = '0'; n.style.width = '100%';
    return n;
  };
  const button = (icon, label, off, fn, mark) => {
    const b = el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', style: 'min-height:0;min-width:2rem;padding:0 .5rem;line-height:1.6', title: label, 'aria-label': label, disabled: off, onclick: fn, dataset: { pathButton: mark } }, icon);
    return b;
  };
  rows.forEach((r, i) => {
    const typed = typeof r.dir === 'number';
    const dir = selectInput([...PATH_DIRS, 'typed'].map((x) => [x, cw('hardware.ui.path.dir.' + x)]), typed ? 'typed' : r.dir, (v) => change((next) => { next[i].dir = v === 'typed' ? rollOf(next[i].dir) : v; }));
    dir.dataset.pathCell = 'dir'; dir.setAttribute('aria-label', cw('hardware.ui.path.row_dir', { n: i + 1 })); dir.style.minWidth = '0'; dir.style.width = '100%';
    const roll = typed ? numInput(r.dir, (v) => change((next) => { next[i].dir = v; }), { min: -360, max: 360, kind: 'angle' }) : null;
    if (roll) { roll.dataset.pathCell = 'roll'; roll.setAttribute('aria-label', cw('hardware.ui.path.row_roll', { n: i + 1 })); roll.style.width = '100%'; }
    box.append(el('div', { dataset: { pathRow: String(i) }, style: 'border-top:1px solid var(--bs-border-color,#8884);padding:.3rem 0' },
      el('div', { style: 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.25rem' },
        cell(cw('hardware.ui.path.len'), num(i, 'len', 1e6, 'hardware.ui.path.row_len')),
        cell(cw('hardware.ui.path.angle'), num(i, 'angle', 270, 'hardware.ui.path.row_angle')),
        cell(cw('hardware.ui.path.radius'), num(i, 'radius', 1e6, 'hardware.ui.path.row_radius')),
        cell(cw('hardware.ui.path.dir'), dir),
        ...(roll ? [cell(cw('hardware.ui.path.roll'), roll)] : [])),
      el('div', { style: 'display:flex;justify-content:flex-end;gap:.25rem;margin-top:.2rem' },
        button('↑', cw('hardware.ui.path.up', { n: i + 1 }), i === 0, () => change((next) => { next.splice(i - 1, 0, ...next.splice(i, 1)); }), 'up'),
        button('↓', cw('hardware.ui.path.down', { n: i + 1 }), i === rows.length - 1, () => change((next) => { next.splice(i + 1, 0, ...next.splice(i, 1)); }), 'down'),
        button('✕', cw('hardware.ui.path.remove', { n: i + 1 }), rows.length <= 1, () => change((next) => { next.splice(i, 1); }), 'remove'))));
  });
  const add = el('button', { type: 'button', className: 'btn btn-sm btn-outline-secondary', disabled: rows.length >= CHANNEL_MAX_ROWS, dataset: { pathButton: 'add' }, onclick: () => change((next) => { next.push({ len: 40, angle: 0, radius: next.at(-1)?.radius || 30, dir: 'left' }); }) }, cw('hardware.ui.path.add'));
  box.append(add, el('p', { className: 'pc-note' }, cw('hardware.ui.path.help')));
  return box;
}

/** The path piece's read-outs. */
function pathNotes(f, p, note) {
  const P = pathOf(f.path), cut = pathPieces(f, p, P), seatedByPath = !pathPlanar(P);
  note(cw('hardware.ui.path.facts', { len: R(+P.total.toFixed(2)), side: R(leastRadius(f, p, 'left')), updown: R(leastRadius(f, p, 'up')) }), { channelPieces: String(cut.list.length), channelLength: String(P.total) });
  if (f.lid !== false) note(cw('hardware.ui.path.lid_len', { len: R(+P.total.toFixed(2)) }), { lidLength: String(P.total) });
  if (cut.list.length > 1) note(cw('hardware.ui.path.pieces', { n: cut.list.length, bed: R(f.bed) }), { pathPieces: String(cut.list.length) });
  if (cut.big) note(cw('hardware.ui.path.big', { x: R(+cut.big[0].toFixed(1)), y: R(+cut.big[1].toFixed(1)), bed: R(f.bed) }), { pathBig: '1' }, 'pc-note is-bad');
  if (!cut.socket) note(cw('hardware.ui.path.no_socket', { min: R(cut.need) }), { pathNoSocket: '1' });
  if (!cut.tongue) note(cw('hardware.ui.path.no_tongue', { min: R(cut.need) }), { pathNoTongue: '1' });
  if (f.baseStyle === 'screw' && !cut.list.some((c) => c.holes.length)) note(cw('hardware.ui.path.no_hole', { min: R(cut.need) }), { pathNoHole: '1' });
  if (f.lid !== false) {
    if (seatedByPath) note(cw('hardware.ui.path.lid_seated'), { lidSeated: 'path' });
    else if (f.pathLid === 'on') note(cw('hardware.ui.path.lid_placed_on'), { lidSeated: 'asked' });
  }
  return P.segs.some((g) => g.kind === 'line');
}

/** The read-outs under the numbers. */
export function cableNotes(f, { el }) {
  const out = [], note = (text, data, cls = 'pc-note') => out.push(el('p', { className: cls, ...(data ? { dataset: data } : {}) }, text));
  if (f.kind === 'cablechannel') {
    const p = channelPlan(f);
    let legs = true;
    if (f.fitting === 'path') {
      try { legs = pathNotes(f, p, note); } catch { return out; }   // rows that cannot be built: the feature says why
    } else if (f.fitting === 'straight') note(t('hardware.ui.facts.channel_straight', { n: p.n, len: R(p.L), tongue: R(f.tongue), bed: R(f.bed) }), { channelPieces: String(p.n), channelLength: String(p.L) });
    else note(t('hardware.ui.facts.channel_piece', { len: R(f.length) }), { channelPieces: '1' });
    if (f.lid !== false && !legs) note(cw('hardware.ui.path.strain_none'), { lidStrain: '' });
    else if (f.lid !== false) {
      const L = lidFacts(f), v = { y: R(L.deflection), e: R(L.strain), a: R(f.allow) };
      const data = { lidStrain: String(L.strain), lidOver: L.over ? '1' : '0' };
      if (f.allow > 0) note(t(L.over ? 'hardware.ui.lid_over' : 'hardware.ui.lid_ok', v), data, L.over ? 'pc-note is-bad' : 'pc-note');
      else note(t('hardware.ui.lid_none', v), data);
    }
    if (f.fitting === 'path' && f.lid !== false && legs) note(cw('hardware.ui.path.strain_legs'));
    note(f.fitting === 'path' ? cw('hardware.ui.path.note') : t('hardware.ui.channel_note'));
    return out;
  }
  const known = chainEnded(f) && CHAIN_END_SCREWS.includes(f.endScrew);
  const F = chainFacts(f, known ? SCREWS : null), E = known ? endFacts(f, SCREWS) : null;
  note(t('hardware.ui.facts.chain', { n: f.links, pitch: R(F.pitch), len: R(F.length), w: R(F.width), h: R(F.Ho), turn: R(F.turn), gap: R(f.clearance) }), { chainLength: String(F.length), chainGap: String(f.clearance) });
  if (E) {
    note(t('hardware.ui.facts.chain_end', { n: E.n, len: R(E.L), screw: E.screw, across: R(E.across), along: R(E.along), hole: R(E.hole), head: R(E.dk) }), { chainEnds: String(E.n), endAcross: String(E.across), endAlong: String(E.along), endLength: String(E.L) });
    if (E.cover) note(t('hardware.ui.facts.chain_cover', { l: R(E.coverL), w: R(E.coverW), t: R(E.coverT), gap: R(E.railGap), h: R(E.top) }), { coverWidth: String(E.coverW), railGap: String(E.railGap), coverLength: String(E.coverL) });
  }
  out.push(...rollView(f, F, E, el));
  note(t('hardware.ui.chain_note'));
  return out;
}

/** The side view of the chain over its bend, with a slider that moves the bend along it. Not a motion study. */
function rollView(f, F, E, el) {
  const NS = 'http://www.w3.org/2000/svg', half = F.Ho / 2;
  const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); return n; };
  let x0 = 0, x1 = F.pitch, y0 = 0, y1 = 0;
  for (let i = 0; i <= 24; i++) {
    for (const j of chainPose(f, F.rollMax * i / 24)) {
      for (const [x, y] of [[j.x, j.y], [j.x + F.pitch * Math.cos(j.a), j.y + F.pitch * Math.sin(j.a)]]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    if (E?.moving) {   // the moving end's bracket reaches on from the last pin
      const j = chainPose(f, F.rollMax * i / 24).at(-1), r = F.pitch + E.L, x = j.x + r * Math.cos(j.a), y = j.y + r * Math.sin(j.a);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  if (E?.fixed) x0 = Math.min(x0, -E.L);
  const svg = svgEl('svg', { viewBox: [x0 - F.Ho, -y1 - F.Ho, x1 - x0 + 2 * F.Ho, y1 - y0 + 2 * F.Ho].join(' '), width: '100%', height: '150', role: 'img', 'aria-label': t('hardware.ui.chain_view') });
  svg.dataset.chainView = '';
  const links = Array.from({ length: f.links }, () => svgEl('rect', { x: -half, y: -half, width: F.pitch + F.Ho, height: F.Ho, rx: half, fill: 'none', stroke: 'currentColor', 'stroke-width': Math.max(0.6, F.Ho / 14) }));
  svg.append(...links);
  // the end brackets: filled, so they read apart from the links; the fixed one (first link) stays put
  const bracket = (x, attr) => { const n = svgEl('rect', { x, y: -half, width: E.L + half, height: F.Ho, rx: half / 3, fill: 'currentColor', 'fill-opacity': 0.3, stroke: 'currentColor', 'stroke-width': Math.max(0.6, F.Ho / 14) }); n.setAttribute(attr, ''); svg.append(n); return n; };
  if (E?.fixed) bracket(-E.L, 'data-chain-fixed');
  const moving = E?.moving ? bracket(-half, 'data-chain-moving') : null;
  const draw = (s) => {
    const pose = chainPose(f, s);
    pose.forEach((j, i) => links[i].setAttribute('transform', `translate(${j.x} ${-j.y}) rotate(${-j.a * 180 / Math.PI})`));
    const end = pose[pose.length - 1];
    svg.dataset.chainEnd = [end.x, end.y, end.a * 180 / Math.PI].map(R).join(',');
    if (moving) moving.setAttribute('transform', `translate(${end.x + F.pitch * Math.cos(end.a)} ${-(end.y + F.pitch * Math.sin(end.a))}) rotate(${-end.a * 180 / Math.PI})`);
  };
  const at = Math.min(F.rollMax, Math.max(0, rollAt.get(f.id) ?? F.rollMax / 2));
  const slider = el('input', { type: 'range', className: 'span pc-range', min: '0', max: String(F.rollMax), step: String(F.rollMax / 200 || 1), value: String(at), 'aria-label': t('hardware.ui.chain_roll'), dataset: { chainRoll: '' } });
  slider.addEventListener('input', () => { rollAt.set(f.id, Number(slider.value)); draw(Number(slider.value)); });
  draw(at);
  return [el('p', { className: 'pc-props-sub' }, t('hardware.ui.chain_roll')), svg, slider];
}
