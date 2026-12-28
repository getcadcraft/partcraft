/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys and identifiers only. */
/**
 * tray.js — 0.16 MW.1728: the Printed hardware kind Insert tray, DOM-free: a loose tray that drops into an open box, the box of a Box and lid, the
 * drawer of a Drawer box, or any hollowed body with a flat rim. Millimetres, 64-bit. Our own design and our own sizes. The geometry is in tray-mesh.js.
 *
 * Fields:
 *   trFor     the id of the box step the tray is made for (an earlier Open box, Box and lid or Drawer box), or 'rim' for a picked rim face
 *   trRim     (trFor 'rim') the flat rim face of a hollowed body, a face reference { name, at }
 *   trRimAt   (trFor 'rim') where it was clicked: with several cavities at one rim, the one nearest this point gets the tray
 *   clearance per side, trFloor (floor plate), wall (the tray's walls), trHigh (wall height from the tray's underside; 0 = up to the rim, or
 *   under a lid's plug), trRest (0 = stands on the floor; else the height above the floor of a ledge it rests on),
 *   trL, trW compartments along and across, trDiv divider thickness, trNotch 'none' | 'two', trNotchW notch width,
 *   trShow  build it inside the box (to check the fit) instead of beside it; gap: the space between the box and the tray laid beside it
 */
import { has, lazyStrings } from './i18n.js';

export const TRAY_NOTCHES = ['none', 'two'];
export const TRAY_CELLS_MAX = 12;
export const TRAY_DEFAULTS = { op: 'add', trFor: '', trRim: null, trRimAt: null, clearance: 0.2, trFloor: 0.8, wall: 1.2, trHigh: 0, trRest: 0, trL: 1, trW: 1, trDiv: 1.2, trNotch: 'none', trNotchW: 20, trShow: false, gap: 10 };
export const TRAY_NUMBERS = ['clearance', 'trFloor', 'wall', 'trHigh', 'trRest', 'trL', 'trW', 'trDiv', 'trNotchW', 'gap'];
export const TRAY_ZERO_OK = ['clearance', 'trHigh', 'trRest', 'gap'];
export const TRAY_COUNTS = ['trL', 'trW'];

/** Whether Properties lists a tray number now. */
export function trayShows(f, k) {
  if (k === 'trDiv') return (f.trL | 0) > 1 || (f.trW | 0) > 1;
  if (k === 'trNotchW') return f.trNotch === 'two';
  if (k === 'gap') return f.trShow !== true;
  return true;
}

/** Whether a step is a box the tray can be made for (by its type; the sizes are checked when it is built). */
export const isTraySource = (g) => !!g && ((g.type === 'hardware' && (g.kind === 'openbox' || g.kind === 'drawerbox') && g.op !== 'cut') || (g.type === 'boxlid' && g.mode === 'sizes'));

/** The English, until the keys are in a language file (which then wins). */
export const TRAY_EN = {
  'hardware.ui.kind.tray': 'Insert tray',
  'input.cmd.feature.hardware-tray': 'Insert tray',
  'ui.tb.fmore.hardware_tray': 'Insert tray',
  'ui.tb.fmore.hardware_tray.title': 'Insert tray: a loose tray that drops into an open box, a box with a lid, a drawer or a hollowed body with a flat rim',
  'pfit.place.hardware.tray': 'Insert tray',
  'hardware.field.trfloor': 'Floor plate (mm)',
  'hardware.field.trhigh': 'Wall height (mm)',
  'hardware.field.trrest': 'Rests at (mm)',
  'hardware.field.trl': 'Compartments along',
  'hardware.field.trw': 'Compartments across',
  'hardware.field.trdiv': 'Divider thickness (mm)',
  'hardware.field.trnotchw': 'Notch width (mm)',
  'hardware.label.tray.clearance': 'Clearance per side (mm)',
  'hardware.label.tray.trfloor': 'Floor plate (mm)',
  'hardware.label.tray.wall': 'Wall thickness (mm)',
  'hardware.label.tray.trhigh': 'Wall height, 0 = up to the rim (mm)',
  'hardware.label.tray.trrest': 'Rests at, 0 = on the floor (mm)',
  'hardware.label.tray.trl': 'Compartments along',
  'hardware.label.tray.trw': 'Compartments across',
  'hardware.label.tray.trdiv': 'Divider thickness (mm)',
  'hardware.label.tray.trnotchw': 'Finger notch width (mm)',
  'hardware.label.tray.gap': 'Gap beside the box (mm)',
  'hardware.ui.tray.for': 'For',
  'hardware.ui.tray.for.rim': 'The rim face {name}',
  'hardware.ui.tray.for.pick': 'A rim face I click',
  'hardware.ui.tray.for.none': 'No box chosen',
  'hardware.ui.tray.for.gone': 'A step that is gone',
  'hardware.ui.tray.pick': 'Click a rim face',
  'hardware.ui.tray.pick_start': '{name}: click the flat rim around the hollow you want the tray for.',
  'hardware.ui.tray.picked': '{name}: the tray is made for {face}.',
  'hardware.ui.tray.notch': 'Finger notches',
  'hardware.ui.tray.notch.none': 'None',
  'hardware.ui.tray.notch.two': 'Two, opposite',
  'hardware.ui.tray.show': 'Show in place (inside the box, to check the fit)',
  'hardware.ui.tray.show_note': 'The tray stands inside the box now, raised {lift} so the two stay separate pieces. Use a section view to check the fit, and untick this before printing.',
  'hardware.ui.tray.show_needs': 'Show in place needs a clearance above 0: touching pieces would join.',
  'hardware.ui.facts.tray': 'The tray is {x} by {y} outside and {h} high, with {c} clearance per side inside a cavity {cx} by {cy} and {d} deep. Floor plate {f}, walls {w}.',
  'hardware.ui.facts.tray_cells': '{n} compartments, each {a} by {b}.',
  'hardware.ui.facts.tray_plug': 'The wall height stops under the lid, which reaches {z} into the box.',
  'hardware.ui.facts.tray_rest': 'The tray rests on the ledge {z} above the floor.',
  'hardware.ui.tray.save.stl': 'Save the tray alone (STL)',
  'hardware.ui.tray.save.3mf': 'Save the tray alone (3MF)',
  'hardware.err.tray_no_box': 'Choose what the tray is for: an Open box, Box and lid or Drawer box made before this step, or click a flat rim face.',
  'hardware.err.tray_gone': 'The box this tray was made for is gone. Choose another box, or click a rim face.',
  'hardware.err.tray_later': 'The box {name} comes after the tray in the list: move the tray below it.',
  'hardware.err.tray_broken': 'The box {name} is not built, so there is nothing to fit the tray to.',
  'hardware.err.tray_source': '{name} is not a box a tray can be made for. Click its rim face instead.',
  'hardware.err.tray_floorless': 'The box {name} has no floor, so a tray has nothing to stand on.',
  'hardware.err.tray_rim_gone': 'The rim face this tray was made for is gone. Click the rim again.',
  'hardware.err.tray_rim_flat': 'The rim face must be flat.',
  'hardware.err.tray_no_body': 'There is no body to hollow yet: make the box first.',
  'hardware.err.tray_not_hollow': 'The body is not hollow under that rim.',
  'hardware.err.tray_islands': 'Something stands inside that cavity (an island or a post), so no loose tray can drop in.',
  'hardware.err.tray_split': 'Walls inside that cavity cut it into pieces, so one tray cannot drop in.',
  'hardware.err.tray_floor': 'The floor under the tray is not flat within 0.2 mm, so the tray would rock.',
  'hardware.err.tray_no_room': 'No room is left for a tray: use a smaller clearance or thinner walls.',
  'hardware.err.tray_walls': 'Walls {w} mm thick leave no room inside a tray {x} by {y} mm.',
  'hardware.err.tray_above_rim': 'The wall height can be at most {max} mm: a higher tray would stick out above the rim.',
  'hardware.err.tray_under_lid': 'The wall height can be at most {max} mm: the lid reaches {z} mm into the box.',
  'hardware.err.tray_shallow': 'The cavity is too shallow for this tray: there is {max} mm of height, less than the floor plate and a wall need.',
  'hardware.err.tray_no_ledge': 'There is no ledge {z} mm above the floor for the tray to rest on. Set Rests at to 0; to use the height above, stack trays on each other instead.',
  'hardware.err.tray_inside': 'The box has something inside, such as dividers, screw posts or board mounts, where the tray would go.',
  'hardware.err.tray_count': 'Compartments along and across are whole numbers from 1 to {max}.',
  'hardware.err.tray_cells_small': 'The compartments would be {a} by {b} mm: use fewer of them or thinner dividers.',
  'hardware.err.tray_notch': 'A finger notch {w} mm wide does not fit: at most {max} mm on this tray.',
  'hardware.err.tray_positive': 'The floor plate, wall and divider thicknesses and the notch width must be above 0; the other numbers 0 or more.',
  'hardware.err.tray_show': 'Show in place needs a clearance above 0 and a box that stands upright, with its drawer shown.',
};

/** Put the English into the page's catalog; a language file's own entry always wins. */
export function trayStrings() {
  const strings = lazyStrings();
  for (const [k, v] of Object.entries(TRAY_EN)) if (!has(k)) strings[k] = v;
}

/** [message key, values] when the numbers themselves are wrong, else null (what depends on the box is checked when it is built). */
export function trayProblem(f) {
  trayStrings();
  const pos = (v) => Number.isFinite(v) && v > 0, nn = (v) => Number.isFinite(v) && v >= 0;
  if (!TRAY_NOTCHES.includes(f.trNotch)) return ['hardware.err.kind'];
  if (!(pos(f.trFloor) && pos(f.wall) && pos(f.trDiv) && pos(f.trNotchW) && nn(f.clearance) && nn(f.trHigh) && nn(f.trRest) && nn(f.gap))) return ['hardware.err.tray_positive'];
  for (const k of TRAY_COUNTS) if (!(Number.isInteger(f[k]) && f[k] >= 1 && f[k] <= TRAY_CELLS_MAX)) return ['hardware.err.tray_count', { max: TRAY_CELLS_MAX }];
  if (f.trFor !== 'rim' && !f.trFor) return ['hardware.err.tray_no_box'];
  if (f.trFor === 'rim' && !f.trRim?.name) return ['hardware.err.tray_no_box'];
  return null;
}

/** Read a file's tray into `out` (untrusted input). `need(ok)` throws; `num(v)` = a finite size in range. */
export function readTray(f, out, need, num) {
  for (const k of TRAY_NUMBERS) need(f[k] === undefined || num(f[k]));
  need(f.trFor === undefined || (typeof f.trFor === 'string' && f.trFor.length <= 60));
  need(f.trNotch === undefined || TRAY_NOTCHES.includes(f.trNotch));
  need(f.trShow === undefined || typeof f.trShow === 'boolean');
  const point = (p) => Array.isArray(p) && p.length === 3 && p.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9);
  const rim = f.trRim ?? null;
  need(rim === null || (typeof rim === 'object' && typeof rim.name === 'string' && rim.name.length > 0 && rim.name.length <= 200 && point(rim.at)));
  need((f.trRimAt ?? null) === null || point(f.trRimAt));
  for (const k of [...TRAY_NUMBERS, 'trFor', 'trNotch', 'trShow']) out[k] = f[k] === undefined ? TRAY_DEFAULTS[k] : f[k];
  out.trRim = rim ? { name: rim.name, at: [...rim.at] } : null;
  out.trRimAt = f.trRimAt ? [...f.trRimAt] : null;
}

/** 0.16 MW.1728: an older PartCraft does not know the kind. */
export const usesTray = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'tray');
