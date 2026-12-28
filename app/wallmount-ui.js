/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * wallmount-ui.js — 0.15 MW.645: the Properties rows and notes of the wall mounts and zip-tie pieces (kinds of Printed hardware; see wallmount.js).
 */
import { t } from './i18n.js';
import { slotPegGeometry, slotPegStrings, SLOTPEG_FRONTS } from './slotpeg.js';   // 0.16 MW.1591
import { SCREW_NAMES, SCREWS, HARDWARE_DEFAULTS, bracketHole } from './hardware.js';
import { OPENING_KINDS, OPENING_DEFAULTS } from './boardopenings.js';   // 0.16 MW.1271
import { boardPlan, BOARD_HOLE_SHAPES, BOARD_HOLE_MODES, BOARD_HOLE_KINDS } from './boardpanel.js';
import { loadLists } from './print-lists.js';
import { CLEAT_SIDES, ZIP_STYLES, PEG_STYLES, JOIN_STYLES, JOIN_SLOT_DEFAULTS, joinSlotGeometry, joinPlateGeometry, joinClipGeometry, wallmountOps, keyholeGeometry, cleatGeometry, zipGeometry, pegGeometry, pegLocked, lockGeometry, LOCK_DEFAULTS, wireGeometry, tongueGeometry, SLOT_BOARD_DEFAULTS, TONGUE_DEFAULTS, TURN_DIRS, WALLMOUNT_DEFAULTS, slotGeometry, wallPegGeometry, placesOf, tidyPlaces, pegPlaceStrings, PEG_MAX_ROWS } from './wallmount.js';

const R = (v) => String(+Number(v).toFixed(4));
const R2 = (v) => String(+Number(v).toFixed(2));

/** The kind was just switched to a wall mount: its starting values, keeping the feature, its place and its turn. */
export function wallmountSwitch(g) {
  const keep = { id: g.id, type: g.type, name: g.name, plane: g.plane, at: g.at, angle: g.angle, reverse: g.reverse, kind: g.kind };
  Object.assign(g, HARDWARE_DEFAULTS.hardware(g.kind), keep);
  if (g.kind === 'boardpegs') delete g.places;   // 0.16 MW.1576
  if (g.kind === 'cleat' && g.plane?.kind === 'face') { g.side = 'part'; g.op = 'add'; }
}
/** The Operation list of a wall-mount kind. */
export const wallmountOpChoices = (f) => wallmountOps(f).map((o) => [o, t(o === 'new' ? 'hardware.ui.op.new' : 'app.op.' + o)]);

export function wallmountRows(f, grid, { field, selectInput, numInput, check, set }) {
  const choice = (label, list, cur, apply) => grid.push(...field(t(label), selectInput(list, cur, (v) => set(t('hardware.undo.choice'), (g) => apply(g, v)))));
  const screw = () => choice('hardware.ui.screw', SCREW_NAMES.map((k) => [k, k]), f.screw, (g, v) => { g.screw = v; });
  if (f.kind === 'boardpanel') {
    choice('hardware.ui.boardholes', BOARD_HOLE_KINDS.map((x) => [x, t('hardware.ui.boardholes.' + x)]), f.boardHoles === 'slot' ? 'slot' : 'round', (g, v) => {   // 0.15: written only for slots
      if (v === 'slot') Object.assign(g, { boardHoles: 'slot', ...SLOT_BOARD_DEFAULTS });
      else { for (const k of ['boardHoles', 'slotW', 'slotH', 'spacingUp']) delete g[k]; g.spacing = WALLMOUNT_DEFAULTS.boardpanel.spacing; }
    });
    grid.push(check(t('hardware.ui.screwholes'), f.screwHoles === true, (v) => set(t('hardware.undo.choice'), (g) => { g.screwHoles = v; })));
    if (f.screwHoles) {
      choice('hardware.ui.hole', BOARD_HOLE_MODES.map((x) => [x, t('hardware.ui.hole.' + x)]), f.holeMode, (g, v) => { g.holeMode = v; });
      if (f.holeMode === 'clear') screw();
      choice('hardware.ui.holeshape', BOARD_HOLE_SHAPES.map((x) => [x, t('hardware.ui.holeshape.' + (x === 'countersunk' ? 'front' : x))]), f.holeShape, (g, v) => { g.holeShape = v; });
    }
    const printers = loadLists().printers;
    if (printers.length) {
      const cur = printers.find((p) => p.bed[0] === f.bedW && p.bed[1] === f.bedD);
      choice('hardware.ui.bedfrom', [['', t('hardware.ui.bedfrom.typed')], ...printers.map((p) => [p.name, p.name])], cur ? cur.name : '',
        (g, v) => { const p = printers.find((x) => x.name === v); if (p) { g.bedW = p.bed[0]; g.bedD = p.bed[1]; } });
    }
    // 0.16 MW.1271: openings between the holes; None writes nothing
    choice('hardware.ui.openings', [['none', t('hardware.ui.openings.none')], ...OPENING_KINDS.map((x) => [x, t('hardware.ui.openings.' + x)])], f.openings ? f.openings.kind : 'none', (g, v) => {
      if (v === 'none') delete g.openings; else g.openings = { ...OPENING_DEFAULTS, ...g.openings, kind: v };
    });
    if (f.openings) for (const k of ['rib', 'size', 'ring', ...(f.openings.kind === 'random' ? ['seed'] : [])]) {
      grid.push(...field(t('hardware.ui.openings.' + k), numInput(f.openings[k], (v) => set(t('hardware.undo.size'), (g) => { g.openings = { ...g.openings, [k]: k === 'seed' ? Math.max(0, Math.round(v)) : v }; }), { min: k === 'seed' ? 0 : 0.000001 })));   // no parameter key: the value lives inside openings
      grid[grid.length - 1].dataset.boardOpen = k;
    }
  } else if (f.kind === 'keyhole') screw();
  else if (f.kind === 'slotpeg') {   // 0.16 MW.1591
    slotPegStrings();
    choice('hardware.ui.slotpeg_legs', [['2', t('hardware.ui.slotpeg_legs.2')], ['1', t('hardware.ui.slotpeg_legs.1')]], String(f.legs), (g, v) => { g.legs = Number(v); });
    choice('hardware.ui.slotpeg_front', SLOTPEG_FRONTS.map((x) => [x, t('hardware.ui.slotpeg_front.' + x)]), f.front, (g, v) => { g.front = v; });
    if (f.op !== 'add') grid.push(check(t('hardware.ui.slotpeg_flat'), f.flatSide === true, (v) => set(t('hardware.undo.choice'), (g) => { g.flatSide = v; })));
  }
  else if (f.kind === 'wallpeg') {   // 0.16
    screw();
    grid.push(check(t('hardware.ui.wallpeg_strip'), f.strip === true, (v) => set(t('hardware.undo.choice'), (g) => { g.strip = v; })));
  }
  else if (f.kind === 'cleat') {
    choice('hardware.ui.side', CLEAT_SIDES.map((x) => [x, t('hardware.ui.side.' + x)]), f.side, (g, v) => {
      g.side = v;
      if (v === 'both' && g.plane?.kind === 'face') g.plane = { kind: 'base', name: 'top' };
      g.op = v === 'part' && g.plane?.kind === 'face' ? 'add' : 'new';
    });
    if (f.side !== 'part' && f.holes > 0) screw();
  } else if (f.kind === 'zipslot') {
    choice('hardware.ui.zipstyle', ZIP_STYLES.map((x) => [x, t('hardware.ui.zipstyle.' + x)]), f.zipStyle, (g, v) => { g.zipStyle = v; g.op = v === 'slots' ? 'cut' : 'add'; });
  } else if (f.kind === 'boardjoiner') {   // 0.15 MW.805
    choice('hardware.ui.joinstyle', JOIN_STYLES.map((x) => [x, t('hardware.ui.joinstyle.' + x)]), f.joinStyle, (g, v) => { g.joinStyle = v; });
    if (f.joinStyle !== 'clip') choice('hardware.ui.joinfor', [['round', t('hardware.ui.joinfor.round')], ['slots', t('hardware.ui.joinfor.slots')]], f.joinFor === 'slots' ? 'slots' : 'round', (g, v) => {   // 0.16 MW.1066: written only for slots
      if (v === 'slots') Object.assign(g, JOIN_SLOT_DEFAULTS);
      else { for (const k of ['joinFor', 'slotW', 'slotH', 'spacingUp']) delete g[k]; g.spacing = WALLMOUNT_DEFAULTS.boardjoiner.spacing; g.holeEdge = WALLMOUNT_DEFAULTS.boardjoiner.holeEdge; }
    });
  } else if (f.kind === 'boardpegs') {   // 0.15 MW.794
    choice('hardware.ui.pegstyle', PEG_STYLES.map((x) => [x, t('hardware.ui.pegstyle.' + x)]), f.pegStyle, (g, v) => {
      if (v === 'slots') Object.assign(g, TONGUE_DEFAULTS);
      else if (g.pegStyle === 'slots') { for (const k of Object.keys(TONGUE_DEFAULTS)) delete g[k]; g.spacing = WALLMOUNT_DEFAULTS.boardpegs.spacing; }
      if (v !== 'pegs') lockOff(g);   // 0.16: the lock tongue is for round holes only
      g.pegStyle = v;
    });
    if (f.pegStyle === 'slots') choice('hardware.ui.turndir', TURN_DIRS.map((x) => [x, t('hardware.ui.turndir.' + x)]), f.turnDir, (g, v) => { g.turnDir = v; });
    const places = f.pegStyle !== 'wire' && f.places !== undefined ? placesOf(f) : null;
    const lowerOn = places ? places.rows > 1 && places.places.slice(places.columns, 2 * places.columns).includes('p') : f.lower === true;
    grid.push(check(t('hardware.ui.lower.' + f.pegStyle), lowerOn, (v) => set(t('hardware.undo.choice'), (g) => {
      if (g.pegStyle === 'wire' || g.places === undefined) { g.lower = v; return; }
      const now = placesOf(g), rows = v ? Math.max(2, now.rows) : now.rows, list = [...tidyPlaces(now.places, rows, now.columns)];
      if (rows > 1) for (let c = now.columns; c < 2 * now.columns; c++) { if (v) list[c] = 'p'; else if (list[c] === 'p') list[c] = '-'; }
      storePlaces(g, rows, now.columns, list.join(''));
    })));
    if (f.pegStyle === 'pegs') grid.push(check(t('hardware.ui.lock'), f.lock === true, (v) => set(t('hardware.undo.choice'), (g) => {   // 0.16: written only while ticked
      if (v) Object.assign(g, LOCK_DEFAULTS);
      else lockOff(g);
    })));
  }
}

/** 0.16 MW.1576: written only while the grid differs from the old shape (hooks on top, with `lower` pegs below), so such a part keeps its file version. */
function storePlaces(g, rows, columns, places) {
  const top = 'h'.repeat(columns);
  if ((rows === 1 && places === top) || (rows === 2 && places === top + 'p'.repeat(columns))) { g.lower = rows === 2; g.rows = 1; delete g.places; return; }
  g.rows = rows; g.places = places; g.lower = rows > 1 && places.slice(columns, 2 * columns).includes('p');
}

const NEXT_PLACE = { h: 'p', p: '-', '-': 'h' };
/** A small drawing of what stands in the place: a hook (its end turned up), a straight peg, or an empty ring. */
function placeIcon(kind) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 20 20', width: '20', height: '20', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.4', 'stroke-linecap': 'round' })) svg.setAttribute(k, v);
  const el = document.createElementNS(NS, kind === '-' ? 'circle' : 'path');
  if (kind === '-') { el.setAttribute('cx', '10'); el.setAttribute('cy', '10'); el.setAttribute('r', '5'); el.setAttribute('stroke-width', '1.4'); }
  else el.setAttribute('d', kind === 'h' ? 'M4 14 H12 Q16 14 16 9 V5' : 'M4 10 H16');
  svg.append(el);
  return svg;
}
let refocus = null;   // the place last stepped: the panel is rebuilt on a change, and the keyboard stays where it was
/** 0.16 MW.1576: Rows and the grid of places, shown after Columns (pegs and slot tongues; the wire hook has none). */
export function pegPlaceRows(f, grid, { field, numInput, set }) {
  pegPlaceStrings();
  const now = placesOf(f);
  if (!now.columns) return;
  grid.push(...field(t('hardware.ui.pegrows'), numInput(now.rows, (v) => set(t('hardware.undo.size'), (g) => {
    const cur = placesOf(g), rows = Math.max(1, Math.min(PEG_MAX_ROWS, Math.round(v)));
    if (rows !== cur.rows) storePlaces(g, rows, cur.columns, tidyPlaces(cur.places, rows, cur.columns));
  }), { min: 1, max: PEG_MAX_ROWS })));
  grid[grid.length - 1].dataset.pegRows = '';
  const box = document.createElement('div');
  box.style.gridColumn = '1 / -1';
  const line = (key, cls) => { const p = document.createElement('p'); p.className = cls; p.textContent = t(key); box.append(p); };
  line('hardware.ui.pegplaces_front', 'pc-note mb-1');
  const table = document.createElement('div');
  table.setAttribute('role', 'group');
  table.setAttribute('aria-label', t('hardware.ui.pegplaces_group') + ', ' + t('hardware.ui.pegplaces_front'));
  table.dataset.pegPlaces = now.places;
  table.style.cssText = `display:grid;grid-template-columns:repeat(${now.columns},2.1rem);gap:.25rem;margin-bottom:.25rem`;
  const buttons = [...now.places].map((kind, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm btn-outline-secondary p-1';
    const name = t('hardware.ui.pegplaces_name', { row: Math.floor(i / now.columns) + 1, col: (i % now.columns) + 1, kind: t('hardware.ui.pegplace.' + (kind === '-' ? 'none' : kind)) });
    b.setAttribute('aria-label', name); b.title = name;
    b.dataset.pegPlace = String(i); b.dataset.pegKind = kind;
    b.append(placeIcon(kind));
    b.addEventListener('click', () => {
      refocus = { id: f.id, i };
      set(t('hardware.undo.choice'), (g) => {
        const cur = placesOf(g), list = [...cur.places];
        list[i] = NEXT_PLACE[list[i]];
        storePlaces(g, cur.rows, cur.columns, list.join(''));
      });
    });
    b.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -now.columns, ArrowDown: now.columns }[e.key];
      if (step === undefined) return;
      e.preventDefault(); e.stopPropagation();
      const j = i + step;
      if (j >= 0 && j < buttons.length && (Math.abs(step) !== 1 || Math.floor(j / now.columns) === Math.floor(i / now.columns))) buttons[j].focus();
    });
    if (refocus && refocus.id === f.id && refocus.i === i) setTimeout(() => { if (b.isConnected) { b.focus(); refocus = null; } }, 0);
    table.append(b);
    return b;
  });
  box.append(table);
  line('hardware.ui.pegplaces_hint', 'pc-note mb-0');
  grid.push(box);
}

/** 0.15: the perforated board's read-outs: the grid, the screws and their real step, the pieces. */
function boardPanelNotes(f, note) {
  const p = boardPlan(f, { holeOf: bracketHole, screws: SCREWS });
  if (p.err) return;
  const range = (s) => (s === null ? '-' : Math.abs(s[1] - s[0]) < 1e-6 ? R2(s[0]) : t('hardware.ui.facts.board_range', { a: R2(s[0]), b: R2(s[1]) }));
  if (p.slot) note('hardware.ui.facts.board_slots', { w: R(p.slot.w), h: R(p.slot.h), across: R(p.slot.across), up: R(p.slot.up), web: R(Math.min(p.slot.across - p.slot.w, p.slot.up - p.slot.h)) }, { boardSlot: JSON.stringify([p.slot.w, p.slot.h]) });
  note('hardware.ui.facts.board_grid', { nx: String(p.nx), ny: String(p.ny), n: String(p.holes.length) }, { boardAcross: String(p.nx), boardUp: String(p.ny), boardHoles: String(p.holes.length) });
  if (p.leftOut) note('hardware.ui.facts.board_left', { n: String(p.leftOut) }, { boardLeft: String(p.leftOut) });
  if (f.openings) {   // 0.16 MW.1271
    note('hardware.ui.facts.board_saved', { pct: String(Math.round(p.saved)), n: String(p.openings.length) }, { boardSaved: String(p.saved), boardOpenings: String(p.openings.length) });
    note('hardware.ui.openings.note', {});
  }
  if (f.screwHoles) {
    note('hardware.ui.facts.board_screws', { n: String(p.screws.length), across: range(p.stepU), up: range(p.stepV) }, { boardScrews: String(p.screws.length), boardStepU: JSON.stringify(p.stepU), boardStepV: JSON.stringify(p.stepV), boardScrewAt: JSON.stringify(p.screws.map((q) => [+R(q.x), +R(q.y)])) });
    if (p.bossD > 0) note('hardware.ui.facts.board_boss', { d: R(p.bossD), h: R(f.standoff) }, { boardBoss: String(p.bossD) });
  }
  const up = f.screwHoles && p.bossD > 0 ? f.standoff : 0;
  const sizes = p.pieces.map((q, i) => t('hardware.ui.facts.board_size', { i: String(i + 1), w: R2(q.x1 - q.x0), d: R2(q.y1 - q.y0), h: R2(f.boardT + (q.screws ? up : 0)) }));
  note('hardware.ui.facts.board_pieces', { n: String(p.pieces.length), list: sizes.join('; ') }, { boardPieces: String(p.pieces.length), boardCutsU: JSON.stringify(p.cutsX.map((v) => +R(v))), boardCutsV: JSON.stringify(p.cutsY.map((v) => +R(v))), boardSizes: JSON.stringify(p.pieces.map((q) => [+R(q.x1 - q.x0), +R(q.y1 - q.y0)])) });
  for (const m of p.moved) note('hardware.ui.facts.board_moved_' + m.axis, { from: R2(m.from), to: R2(m.to) }, { boardMoved: m.axis });
  for (const axis of p.extra) note('hardware.ui.facts.board_extra_' + axis, {}, { boardExtra: axis });
  if (f.screwHoles) p.pieces.forEach((q, i) => { if (q.screws < 2) note('hardware.ui.facts.board_few_' + q.screws, { i: String(i + 1) }, { boardFew: String(i + 1) }); });
}

/** 0.15: the tongues' read-outs. */
function tongueNotes(f, note) {
  const g = tongueGeometry(f);
  if (!(g.play > 0 && Number.isFinite(g.radius) && Number.isInteger(f.columns))) return;
  const list = (pts) => pts.map(([u, v]) => `(${R2(u)}, ${R2(v)})`).join(' ');
  note('hardware.ui.facts.tongue', { t: R(f.tongueT), w: R(f.tongueW), sw: R(f.slotW), sh: R(f.slotH), room: R2(g.room), fit: R(f.clearance) }, { tongueRoom: String(g.room) });
  if (f.places === undefined) {
    note('hardware.ui.facts.tongue_at', { list: list(g.upper) }, { pegUpper: JSON.stringify(g.upper) });
    if (f.lower) note('hardware.ui.facts.tongue_lower', { list: list(g.lowerAt), len: R(g.lowerL) }, { pegLower: JSON.stringify(g.lowerAt) });
  } else placeNotes(f, g, note, list);
  note('hardware.ui.facts.tongue_turn_' + f.turnDir, { len: R(f.turnL), radius: R2(g.radius), reach: R2(g.reach), catch: R2(g.catches) }, { tongueReach: String(g.reach), tongueCatch: String(g.catches) });
  if (g.through) note('hardware.ui.facts.tongue_through', {}, { tongueHang: 'through' });
  else note('hardware.ui.facts.tongue_tilt_' + f.turnDir, { tilt: String(Math.round(g.tilt)) }, { tongueHang: 'tilt' });
}

/** 0.16 MW.1576: the read-outs of a part with its own grid of places. */
function placeNotes(f, g, note, list) {
  const data = (pts) => JSON.stringify(pts.map(([u, v]) => [+R(u), +R(v)]));
  if (g.hooks.length) note('hardware.ui.facts.hooks_at', { list: list(g.hooks) }, { pegUpper: data(g.hooks) });
  if (g.pegs.length) note('hardware.ui.facts.pegs_at', { list: list(g.pegs), len: R(g.lowerL) }, { pegLower: data(g.pegs) });
  if (new Set(g.places.filter((q) => q.kind === 'h').map((q) => q.row)).size > 1) note('hardware.ui.facts.hook_rows', {}, { hookRows: '1' });
}

/** 0.16: unticked: the lock's own fields go; `allow` is a field every hardware step has, so it goes back to 0 (not typed). */
function lockOff(g) {
  if (g.lock === undefined) return;
  delete g.lock; delete g.lockCatch; delete g.lockT; g.allow = 0;
}

/** 0.16: the lock tongue's read-outs: how the part goes on, where the tongues are, the bend, the strain, the width and how far the catch passes the hole. */
function lockNotes(f, g, note) {
  const k = lockGeometry(f);
  if (!(Number.isFinite(k.strain) && k.c > 0 && k.t > 0)) return;
  const list = k.at.map(([u, v]) => `(${R2(u)}, ${R2(v)})`).join(' ');
  note('hardware.ui.facts.lock_push', { rise: R(g.tip), tip: R(f.tipH) }, { lockTip: String(g.tip) });
  note(f.places === undefined ? 'hardware.ui.facts.lock_at' : 'hardware.ui.facts.lock_at_places', { list, t: R(k.t), w: R2(k.w), len: R2(k.length) }, { lockAt: JSON.stringify(k.at), lockWidth: String(k.w), lockLength: String(k.length) });
  note('hardware.ui.facts.lock_count', { n: String(k.at.length) }, { lockCount: String(k.at.length) });
  note('hardware.ui.facts.lock_bend', { y: R(k.deflection), e: R2(k.strain) }, { lockBend: String(k.deflection), lockStrain: String(k.strain) });
  if (k.allow > 0) note(k.over ? 'hardware.ui.facts.lock_over' : 'hardware.ui.facts.lock_allow', { a: R(k.allow) }, { lockAllow: String(k.allow), lockOver: k.over ? '1' : '0' });
  else note('hardware.ui.strain_none', {}, { lockAllow: '0' });
  if (k.engage > 0) note('hardware.ui.facts.lock_catch', { e: R2(k.engage), h: R2(Math.max(0, k.hang)), z: R2(k.peak) }, { lockEngage: String(k.engage), lockPeak: String(k.peak) });
}

/** 0.15 MW.794: the peg and wire-hook read-outs. */
function boardNotes(f, note) {
  pegPlaceStrings();
  if (f.pegStyle === 'slots') { tongueNotes(f, note); return; }
  if (f.pegStyle === 'wire') {
    const g = wireGeometry(f);
    if (!(g.slot > 0 && Number.isFinite(g.top))) return;
    note('hardware.ui.facts.wire', { slot: R(g.slot), lip: R(g.lip), depth: R(g.depth), h: R(g.top + g.lip) }, { wireSlot: String(g.slot), wireRest: f.lower ? String(g.restAt) : '' });
    if (f.lower) note('hardware.ui.facts.wire_rest', { spacing: R(f.spacing), h: R(g.restH) });
    return;
  }
  const g = pegGeometry(f);
  if (!(g.d > 0 && Number.isInteger(f.columns))) return;
  const list = (pts) => pts.map(([u, v]) => `(${R2(u)}, ${R2(v)})`).join(' ');
  note('hardware.ui.facts.peg', { d: R(g.d), hole: R(f.holeD), fit: R(f.clearance) }, { pegDiameter: String(g.d) });
  if (f.places === undefined) {
    note('hardware.ui.facts.peg_at', { list: list(g.upper) }, { pegUpper: JSON.stringify(g.upper) });
    if (f.lower) note('hardware.ui.facts.peg_lower', { list: list(g.lowerAt), len: R(g.lowerL) }, { pegLower: JSON.stringify(g.lowerAt) });
  } else placeNotes(f, g, note, list);
  if (pegLocked(f)) lockNotes(f, g, note);   // 0.16
  else if (Number.isFinite(g.turn)) note('hardware.ui.facts.peg_tilt', { tip: R(f.tipH), max: R(Math.floor(g.maxTip * 100) / 100), radius: R2(g.radius), reach: R2(g.reach), tilt: String(Math.round(g.tilt)), above: R(Math.max(0, Math.floor(g.above))) },
    { pegTilt: String(g.tilt), pegReach: String(g.reach), pegMaxTip: String(g.maxTip), pegAbove: String(g.above) });
}

/** 0.15 MW.805: the joiner's read-outs. */
function joinerNotes(f, note) {
  if (f.joinStyle === 'clip') {
    const g = joinClipGeometry(f);
    if (!(g.inside > 0 && g.reach > 0)) return;
    note('hardware.ui.facts.join_clip', { inside: R(g.inside), board: R(f.boardT), fit: R(f.clearance), w: R(g.outW), h: R(g.outH), len: R(g.length) }, { joinInside: String(g.inside), joinOutW: String(g.outW), joinOutH: String(g.outH) });
    return;
  }
  if (f.joinFor === 'slots') {   // 0.16 MW.1066
    const s = joinSlotGeometry(f);
    if (!(s.w > 0 && s.h > 0 && s.apart > 0 && s.tongues.length)) return;
    note('hardware.ui.facts.join_tongue', { w: R(s.w), h: R(s.h), fit: R(f.clearance), len: R(s.tongueL), lead: R(s.lead), n: String(s.tongues.length) }, { joinTongueW: String(s.w), joinTongueH: String(s.h), joinTongueLength: String(s.tongueL), joinTongues: String(s.tongues.length) });
    note('hardware.ui.facts.join_slot_plate', { apart: R(s.apart), edge: R(f.holeEdge), seam: R(f.seam), w: R(s.width), h: R(s.height), t: R(s.thick), up: R(f.spacingUp) }, { joinApart: String(s.apart), joinWidth: String(s.width), joinHeight: String(s.height) });
    const cols = Math.round(s.grid);
    if (Math.abs(s.grid - cols) < 1e-6 && cols >= 1) note('hardware.ui.facts.join_slot_grid', { n: String(cols), spacing: R(f.spacing) });
    return;
  }
  const g = joinPlateGeometry(f);
  if (!(g.d > 0 && g.apart > 0 && g.pegs.length)) return;
  note('hardware.ui.facts.join_peg', { d: R(g.d), hole: R(f.holeD), fit: R(f.clearance), len: R(g.pegL), n: String(g.pegs.length) }, { joinPeg: String(g.d), joinPegLength: String(g.pegL) });
  note('hardware.ui.facts.join_plate', { apart: R(g.apart), edge: R(f.holeEdge), seam: R(f.seam), w: R(g.width), h: R(g.height), t: R(g.thick) }, { joinApart: String(g.apart), joinWidth: String(g.width), joinHeight: String(g.height) });
}

/** 0.16 MW.1591: the slot peg's read-outs: the body, the catches, the bend, the volume, how it goes in and how it prints. */
function slotPegNotes(f, r, note) {
  const k = slotPegGeometry(f);
  if (!(k.bw > 0 && k.bl > 0 && Number.isFinite(k.strain))) return;
  note('hardware.ui.facts.slotpeg_body', { w: R(k.bw), l: R(k.bl), sw: R(f.slotW), sh: R(f.slotH) }, { slotpegBody: JSON.stringify([+R(k.bw), +R(k.bl)]) });
  if (k.catches > 0) note('hardware.ui.facts.slotpeg_catch', { e: R2(k.catches), fit: R(f.clearance) }, { slotpegCatch: String(k.catches) });
  if (k.deflect > 0) {
    if (k.allow > 0) note('hardware.ui.facts.slotpeg_bend', { y: R2(k.deflect), s: R2(k.strain), a: R(k.allow) }, { slotpegStrain: String(k.strain), slotpegAllow: String(k.allow) });
    else note('hardware.ui.facts.slotpeg_bend_none', { y: R2(k.deflect), s: R2(k.strain) }, { slotpegStrain: String(k.strain), slotpegAllow: '0' });
  }
  const vol = r.info?.slotpeg?.volume;
  if (Number.isFinite(vol)) note('hardware.ui.facts.slotpeg_volume', { v: R2(vol) }, { slotpegVolume: String(vol) });
  note('hardware.ui.facts.slotpeg_in' + (f.legs === 1 ? 1 : 2), {}, { slotpegIn: String(f.legs) });
  if (f.op === 'add') note('hardware.ui.facts.slotpeg_add', {});
  else if (f.flatSide) note('hardware.ui.facts.slotpeg_print', {}, { slotpegPrint: 'flat' });
  else note('hardware.ui.facts.slotpeg_print_support', { m: R(f.margin + f.clearance / 2) }, { slotpegPrint: 'support' });
}

export function wallmountNotes(f, r, el) {
  const out = [], info = r.info?.mount;
  const note = (key, vals, dataset) => out.push(el('p', { className: 'pc-note', ...(dataset ? { dataset } : {}) }, t(key, vals)));
  if (f.kind === 'keyhole') {
    const g = keyholeGeometry(f, SCREWS);
    if (Number.isFinite(g.depth)) note('hardware.ui.facts.keyhole', { entry: R(g.entry), slot: R(g.slot), travel: R(g.travel), lip: R(g.lip), pocket: R(g.pocket), depth: R(g.depth) }, { keyEntry: String(g.entry), keySlot: String(g.slot), keyDepth: String(g.depth) });
  } else if (f.kind === 'slotback') {   // 0.16: the pair's numbers, under the same labels as on the peg
    const g = slotGeometry(f);
    if (Number.isFinite(g.depth) && g.at.length) {
      note('hardware.ui.facts.slotback', { n: String(g.at.length), entry: R(g.entry), slot: R(g.slot), w: R(g.width), h: R(g.height), depth: R(g.depth) }, { slotEntry: String(g.entry), slotWidth: String(g.slot), slotCount: String(g.at.length), slotDepth: String(g.depth) });
      note('hardware.ui.facts.pegpair', { head: R(f.headD), neck: R(f.neckD), lip: R(f.lip), pocket: R(f.pocket), fit: R(f.clearance), spacing: R(f.spacing) }, { pegPair: JSON.stringify([f.headD, f.neckD, f.lip, f.pocket, f.clearance, f.spacing]) });
    }
  } else if (f.kind === 'wallpeg') {
    const g = wallPegGeometry(f, SCREWS);
    if (Number.isFinite(g.height) && g.at.length) {
      note('hardware.ui.facts.wallpeg', { n: String(g.at.length), head: R(g.head), neck: R(g.neck), headh: R(g.headH), neckl: R(g.neckL), h: R(g.height) }, { pegHead: String(g.head), pegNeck: String(g.neck), pegCount: String(g.at.length), pegHeight: String(g.height) });
      note('hardware.ui.facts.pegpair', { head: R(f.headD), neck: R(f.neckD), lip: R(f.lip), pocket: R(f.pocket), fit: R(f.clearance), spacing: R(f.spacing) }, { pegPair: JSON.stringify([f.headD, f.neckD, f.lip, f.pocket, f.clearance, f.spacing]) });
    }
  } else if (f.kind === 'slotpeg') {   // 0.16 MW.1591
    slotPegStrings();
    slotPegNotes(f, r, note);
  } else if (f.kind === 'cleat') {
    const g = cleatGeometry(f, SCREWS);
    if (Number.isFinite(g.back)) note('hardware.ui.facts.cleat', { bevel: R(f.bevel), back: R(g.back), front: R(f.height), t: R(f.thick) }, { cleatBack: String(g.back), cleatBevel: String(f.bevel) });
  } else if (f.kind === 'zipslot' || f.kind === 'zipanchor') {
    const g = zipGeometry(f);
    if (Number.isFinite(g.ow)) note('hardware.ui.facts.zip', { w: R(g.ow), h: R(g.oh) }, { zipWidth: String(g.ow), zipHeight: String(g.oh) });
  }
  else if (f.kind === 'boardpegs') boardNotes(f, note);   // 0.15 MW.794
  else if (f.kind === 'boardpanel') boardPanelNotes(f, note);
  else if (f.kind === 'boardjoiner') joinerNotes(f, note);   // 0.15 MW.805
  if (info && info.left !== undefined) note('hardware.ui.facts.mount_skin', { thick: R(info.thick), left: R(info.left) }, { mountThick: String(info.thick), mountLeft: String(info.left) });
  note('hardware.ui.' + f.kind + (f.kind === 'boardpegs' && f.pegStyle !== 'pegs' ? '_' + f.pegStyle : '') + (f.kind === 'boardpanel' && f.boardHoles === 'slot' ? '_slot' : '') + (f.kind === 'boardjoiner' && f.joinStyle === 'clip' ? '_clip' : f.kind === 'boardjoiner' && f.joinFor === 'slots' ? '_slots' : '') + '_note');
  return out;
}
