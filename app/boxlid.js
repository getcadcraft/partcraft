/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * boxlid.js — 0.13 MW.21: the Box and lid feature's data (DOM-free). The solids are built in boxlid-mesh.js.
 *
 *   boxlid { mode: 'sizes' | 'opening',
 *            plane: PlaneRef, at: [u, v] (the box's centre on that plane), angle (° about the plane's normal)   -- sizes only
 *            length, width, height (outside), wall, floor, radius (outside corner; 0 = square)               -- sizes only
 *            faces: [FaceRef] (the one flat rim face of an open part)                                         -- opening only
 *            style: 'plug' | 'cap' | 'both' | 'flat', thick (the lid plate), depth (the step, skirt or groove depth),
 *            clearance (mm per mating side; presets Tight 0.1, Normal 0.2, Loose 0.4), gap (mm between box and lid) }
 *
 * The mesh kernel keeps one solid per part and a lid that touched the box would fuse with it, so the lid is a second piece beside the box
 * (gap apart) and turned the way it prints: plate down on the build plane, step / skirt up. It never touches the box.
 */
import { registerParamField } from './params-part.js';
import { t } from './i18n.js';
import { SCREWS } from './hardware.js';
import { BOXLID_GRIPS, SCREW_DEFAULTS, SCREW_KEYS, screwDims } from './boxlid-screw.js';   // 0.14 MW.462: the screw-in style

export const BOXLID_MODES = ['sizes', 'opening'];
export const BOXLID_STYLES = ['plug', 'cap', 'both', 'flat', 'screw'];   // 0.14 MW.462: screw (round openings only)
export { BOXLID_GRIPS };
/** The fit presets: clearance per mating side, mm. */
export const BOXLID_FITS = { tight: 0.1, normal: 0.2, loose: 0.4 };
export const BOXLID_LABELS = { get boxlid() { return t('model.feature.boxlid'); } };
export const BOXLID_POSTS = [0, 4, 6, 8];
export const BOXLID_POST_HOLES = ['tap', 'typed'];
export const BOXLID_LID_HOLES = ['plain', 'countersunk'];
export const BOXLID_BASE = { boxlid: 'BoxLid' };
export const BOXLID_ICONS = { boxlid: 'box-seam' };

export const BOXLID_DEFAULTS = {
  boxlid: (mode = 'sizes') => ({
    mode: mode === 'opening' ? 'opening' : 'sizes', plane: { kind: 'base', name: 'top' }, at: [0, 0], angle: 0,
    length: 80, width: 50, height: 30, wall: 2, floor: 2, radius: 4, faces: [],
    style: 'plug', thick: 2, depth: 4, clearance: BOXLID_FITS.normal, gap: 10,
    posts: 0, postD: 7, postScrew: 'M3', postHole: 'tap', postHoleD: 2.5, postDepth: 10, lidHole: 'plain',   // 0.13 MW.94: screw posts (0 = none)
    mounts: [], mountH: 5, mountD: 6, mountHole: 'tap', mountHoleD: 2.5, mountDepth: 4,
  }),
};

const label = (key) => ({ get label() { return t('boxlid.field.' + key); } });
const sizes = (f) => f.mode !== 'opening';
registerParamField('boxlid', 'length', { ...label('length'), kind: 'length', min: 1e-6, max: 1e6, when: sizes });
registerParamField('boxlid', 'width', { ...label('width'), kind: 'length', min: 1e-6, max: 1e6, when: sizes });
registerParamField('boxlid', 'height', { ...label('height'), kind: 'length', min: 1e-6, max: 1e6, when: sizes });
registerParamField('boxlid', 'wall', { ...label('wall'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'floor', { ...label('floor'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'radius', { ...label('radius'), kind: 'length', min: 0, max: 1e5, when: sizes });
registerParamField('boxlid', 'thick', { ...label('thick'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('boxlid', 'depth', { ...label('depth'), kind: 'length', min: 1e-6, max: 1e5 });
registerParamField('boxlid', 'clearance', { ...label('clearance'), kind: 'length', min: 0, max: 100 });
registerParamField('boxlid', 'pitch', { ...label('pitch'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'screw' });
registerParamField('boxlid', 'threadDepth', { ...label('thread_depth'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'screw' });
registerParamField('boxlid', 'ringWall', { ...label('ring_wall'), kind: 'length', min: 1e-6, max: 1e4, when: (f) => f.style === 'screw' && !!f.ring });
registerParamField('boxlid', 'gap', { ...label('gap'), kind: 'length', min: 0, max: 1e6 });
registerParamField('boxlid', 'postD', { ...label('post_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'postHoleD', { ...label('post_hole_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'postDepth', { ...label('post_depth'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountH', { ...label('mount_h'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountD', { ...label('mount_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountHoleD', { ...label('mount_hole_d'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'mountDepth', { ...label('mount_depth'), kind: 'length', min: 1e-6, max: 1e5, when: sizes });
registerParamField('boxlid', 'angle', { ...label('angle'), kind: 'angle', min: -3600, max: 3600, when: sizes });

/** The fit preset name a clearance is (tight | normal | loose), or 'custom'. */
export const fitOf = (c) => Object.keys(BOXLID_FITS).find((k) => Math.abs(BOXLID_FITS[k] - c) < 1e-9) || 'custom';

/** [message key, values] when the sizes cannot make the box and lid, else null. The words say what to change. */
export function boxlidProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  if (!BOXLID_STYLES.includes(f.style)) return ['boxlid.err.style'];
  if (!(pos(f.thick) && Number.isFinite(f.clearance) && f.clearance >= 0 && Number.isFinite(f.gap) && f.gap >= 0)) return ['boxlid.err.positive'];
  if (f.style !== 'flat' && f.style !== 'screw' && !pos(f.depth)) return ['boxlid.err.positive'];
  if (f.style === 'screw' && !screwFieldsOk(f)) return ['boxlid.err.positive'];
  if (f.mode === 'opening') return null;   // the opening is checked against the rim face when it is built
  if (!(pos(f.length) && pos(f.width) && pos(f.height) && pos(f.wall) && pos(f.floor) && Number.isFinite(f.radius) && f.radius >= 0)) return ['boxlid.err.positive'];
  const short = Math.min(f.length, f.width);
  if (2 * f.wall >= short) return ['boxlid.err.wall', { max: +(short / 2).toPrecision(6) }];
  if (f.radius > short / 2) return ['boxlid.err.radius', { max: +(short / 2).toPrecision(6) }];
  if (f.floor >= f.height) return ['boxlid.err.floor'];
  if (f.style === 'screw') return screwProblem(f);
  if (f.style !== 'flat' && f.depth > f.height - f.floor) return ['boxlid.err.depth', { max: +(f.height - f.floor).toPrecision(6) }];
  if (f.style !== 'flat' && 2 * f.clearance >= short - 2 * f.wall) return ['boxlid.err.clearance'];
  return postProblem(f);
}

/** The screw fields hold usable numbers (a field left out takes its starting value). */
export function screwFieldsOk(f) {
  const pos = (v) => v === undefined || (Number.isFinite(v) && v > 0);
  return pos(f.pitch) && pos(f.threadDepth) && pos(f.turns) && pos(f.ringWall) && (f.grip === undefined || BOXLID_GRIPS.includes(f.grip))
    && (f.flats === undefined || (Number.isInteger(f.flats) && f.flats >= 3 && f.flats <= 24)) && (f.ring === undefined || typeof f.ring === 'boolean');
}

/** The screw-in lid of a box typed in sizes: the box must be round, and the thread must fit the wall and the height. → [key, values] | null */
export function screwProblem(f) {
  if ((f.posts | 0) > 0 || (f.mounts || []).length) return ['boxlid.err.screw_posts'];
  if (!(Math.abs(f.length - f.width) < 1e-9 * Math.max(1, f.length) && f.radius >= f.length / 2 - 1e-9)) return ['boxlid.err.screw_round'];
  const d = screwDims(f, (f.length - 2 * f.wall) / 2, f.wall);
  if (d.error) return d.error;
  if (d.zone > f.height - f.floor) return ['boxlid.err.depth', { max: +(f.height - f.floor).toPrecision(6) }];
  return null;
}

/** Head diameter of a countersunk screw: twice the nominal size (the flat-head screw standards put it at about that; a 90 degree cone). */
export const headD = (screw) => 2 * SCREWS[screw].d;

/** Where the wall posts stand, in the box's own frame (centre of the box at 0, 0): [[x, y], ...] (4, 6 or 8; none for 0). */
export function postCentres(f) {
  const n = f.posts | 0;
  if (!(n > 0)) return [];
  const cx = (f.length - 2 * f.wall - f.postD) / 2, cy = (f.width - 2 * f.wall - f.postD) / 2;
  const p = [[cx, cy], [-cx, cy], [-cx, -cy], [cx, -cy]];
  if (n >= 6) p.push([0, cy], [0, -cy]);
  if (n >= 8) p.push([cx, 0], [-cx, 0]);
  return p;
}

/** Top of the posts above the box's base: the rim for flat and cap lids, the step depth below it for plug and both. */
export const postTop = (f) => f.height - ((f.style === 'plug' || f.style === 'both') ? f.depth : 0);

/** Where the board mounts stand in the box's own frame (centre 0, 0): each [x, y] is measured from the inside corner. */
export const mountCentres = (f) => (f.mounts || []).map(([x, y]) => [x - (f.length - 2 * f.wall) / 2, y - (f.width - 2 * f.wall) / 2]);

/** Shortest distance from the point (px, py) to the box [x0, x1] x [y0, y1] (0 inside). */
const distToRect = (px, py, x0, x1, y0, y1) => Math.hypot(Math.max(x0 - px, 0, px - x1), Math.max(y0 - py, 0, py - y1));

/** Screw posts and board mounts: [message key, values] when they cannot be made, else null. Sizes mode only. */
function postProblem(f) {
  const pos = (v) => Number.isFinite(v) && v > 0;
  const n = f.posts | 0, m = f.mounts || [];
  if (!BOXLID_POSTS.includes(f.posts) || !BOXLID_POST_HOLES.includes(f.postHole) || !BOXLID_LID_HOLES.includes(f.lidHole) || !BOXLID_POST_HOLES.includes(f.mountHole)) return ['boxlid.err.posts_kind'];
  if (!Array.isArray(m) || (m.length === 1 || m.length > 6) || !m.every((q) => Array.isArray(q) && q.length === 2 && q.every(Number.isFinite))) return ['boxlid.err.mounts_count'];
  const inL = f.length - 2 * f.wall, inW = f.width - 2 * f.wall;
  const topH = postTop(f) - f.floor;   // free height above the floor
  if (n > 0) {
    if (!SCREWS[f.postScrew]) return ['boxlid.err.posts_kind'];
    if (!(pos(f.postD) && pos(f.postDepth) && (f.postHole === 'tap' || pos(f.postHoleD)))) return ['boxlid.err.positive'];
    if (f.postD > Math.min(inL, inW)) return ['boxlid.err.post_wide', { max: +Math.min(inL, inW).toPrecision(6) }];
    const need = n >= 8 ? [3, 3] : n >= 6 ? [3, 2] : [2, 2];   // posts along the length and the width
    if (need[0] * f.postD >= inL || need[1] * f.postD >= inW) return ['boxlid.err.posts_meet'];
    if (!(topH > 0) || f.postDepth > topH) return ['boxlid.err.post_deep', { max: +Math.max(topH, 0).toPrecision(6) }];
    const hd = f.postHole === 'tap' ? SCREWS[f.postScrew].tap : f.postHoleD;
    if (hd > f.postD - 2 * f.wall) return ['boxlid.err.post_hole', { max: +Math.max(f.postD - 2 * f.wall, 0).toPrecision(6) }];
    if (f.lidHole === 'countersunk') {
      const head = headD(f.postScrew), cone = (head - SCREWS[f.postScrew].clear) / 2;
      if (head / 2 > f.wall + f.postD / 2 || cone >= f.thick) return ['boxlid.err.countersink', { max: +Math.min(2 * (f.wall + f.postD / 2), SCREWS[f.postScrew].clear + 2 * f.thick).toPrecision(6) }];
    }
  }
  if (m.length) {
    if (!(pos(f.mountH) && pos(f.mountD) && pos(f.mountDepth) && (f.mountHole === 'tap' || pos(f.mountHoleD)))) return ['boxlid.err.positive'];
    if (f.mountH > topH) return ['boxlid.err.mount_high', { max: +Math.max(topH, 0).toPrecision(6) }];
    if (f.mountDepth > f.mountH) return ['boxlid.err.mount_deep', { max: f.mountH }];
    const sc = f.postScrew && SCREWS[f.postScrew] ? SCREWS[f.postScrew].tap : 0;
    const md = f.mountHole === 'tap' ? sc : f.mountHoleD;
    if (md >= f.mountD) return ['boxlid.err.mount_hole', { max: f.mountD }];
    const r = f.mountD / 2;
    for (let i = 0; i < m.length; i++) {
      const [x, y] = m[i];
      if (x < r || y < r || x > inL - r || y > inW - r) return ['boxlid.err.mount_out', { n: i + 1 }];
      for (let j = 0; j < i; j++) if (Math.hypot(x - m[j][0], y - m[j][1]) < f.mountD) return ['boxlid.err.mount_meet_mount', { n: i + 1, m: j + 1 }];
      for (const [px, py] of postCentres(f)) {   // the post and its web to the walls (a box a post wide)
        const qx = px + inL / 2, qy = py + inW / 2, pr = f.postD / 2;
        let d = Math.hypot(x - qx, y - qy) - pr;
        // webs: a strip a post wide from the post's centre to the nearest wall(s)
        const sx = Math.abs(px) < 1e-9 ? 0 : (px > 0 ? 1 : -1), sy = Math.abs(py) < 1e-9 ? 0 : (py > 0 ? 1 : -1);
        if (sx) d = Math.min(d, distToRect(x, y, sx > 0 ? qx : 0, sx > 0 ? inL : qx, qy - pr, qy + pr));
        if (sy) d = Math.min(d, distToRect(x, y, qx - pr, qx + pr, sy > 0 ? qy : 0, sy > 0 ? inW : qy));
        if (d < r) return ['boxlid.err.mount_meet_post', { n: i + 1 }];
      }
    }
  }
  return null;
}

/** Area of a rounded rectangle: length x width with corner radius r (r = 0: square). 64-bit. */
export const roundedArea = (L, W, r) => L * W - (4 - Math.PI) * r * r;

/**
 * The closed-form volumes of the true shapes (mm³, what the facets approach as the Curves setting rises) and the measured sizes, sizes mode:
 * { box, lid, opening: [l, w], step: [l, w] (plug core), skirtInside: [l, w] (cap), groove (both: wall + 2 x clearance), plate: [l, w] }.
 */
export function boxlidFacts(f) {
  const { length: L, width: W, height: H, wall: w, floor: fl, radius: r, thick: T, depth: D, clearance: c } = f;
  const rin = Math.max(r - w, 0);
  const box = roundedArea(L, W, r) * H - roundedArea(L - 2 * w, W - 2 * w, rin) * (H - fl);
  const open = [L - 2 * w, W - 2 * w];
  const stepL = open[0] - 2 * c, stepW = open[1] - 2 * c, stepR = Math.max(rin - c, 0);
  const ring = (Lx, Wx, Rx) => {   // a plug's step: a wall thick ring, solid when the wall would meet itself
    const il = Lx - 2 * w, iw = Wx - 2 * w;
    return il > 0 && iw > 0 ? roundedArea(Lx, Wx, Rx) - roundedArea(il, iw, Math.max(Rx - w, 0)) : roundedArea(Lx, Wx, Rx);
  };
  let lid = 0, plate = [L, W];
  if (f.style === 'flat') lid = roundedArea(L, W, r) * T;
  else if (f.style === 'plug') lid = roundedArea(L, W, r) * T + ring(stepL, stepW, stepR) * D;
  else {
    const pl = L + 2 * (c + w), pw = W + 2 * (c + w), pr = r + c + w;
    plate = [pl, pw];
    const skirt = roundedArea(pl, pw, pr) - roundedArea(L + 2 * c, W + 2 * c, r + c);
    lid = roundedArea(pl, pw, pr) * T + skirt * D + (f.style === 'both' ? roundedArea(stepL, stepW, stepR) * D : 0);
  }
  const posts = f.posts | 0;
  if (f.style === 'screw' && !screwProblem(f)) {   // the screw-in lid: plate of the box's outline + a threaded plug (the thread's numbers: form, pitch, depth, where, plug length)
    const sd = screwDims(f, (L - 2 * w) / 2, w);
    lid = roundedArea(L, W, r) * T + Math.PI * sd.rPlug[0] ** 2 * sd.lp;
    return { posts, mounts: 0, screwUpTo: 0, box, lid, opening: open, step: [2 * sd.rPlug[1], 2 * sd.rPlug[1]], skirtInside: [0, 0], groove: 0, plate, screw: { form: 'trapezoid-45', pitch: sd.pitch, depth: sd.depth, where: sd.where, plug: sd.lp, hole: 2 * sd.hole, major: 2 * sd.rPlug[1], minor: 2 * sd.rPlug[0] } };
  }
  return { posts, mounts: (f.mounts || []).length, screwUpTo: posts > 0 ? T + f.postDepth : 0, box, lid, opening: open, step: [stepL, stepW], skirtInside: [L + 2 * c, W + 2 * c], groove: w + 2 * c, plate };
}

/** Read one boxlid from a file (untrusted); `c` is part.js's reader context. Throws Error with a plain message. */
export function readBoxlid(f, g, c, goodName, nameFeatures) {
  const need = (ok, key) => { if (!ok) throw new Error(t(key, { name: g.name })); };
  const num = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  need(BOXLID_MODES.includes(f.mode), 'boxlid.file.bad.mode');
  need(BOXLID_STYLES.includes(f.style), 'boxlid.file.bad.style');
  need(Array.isArray(f.at) && f.at.length === 2 && f.at.every((v) => num(v, -1e9, 1e9)), 'boxlid.file.bad.at');
  need(f.angle === undefined || num(f.angle, -3600, 3600), 'boxlid.file.bad.at');
  const plane = (() => { try { return c.readPlane(f.plane, c.ids, c.types); } catch (e) { throw new Error(t('boxlid.file.bad.plane', { name: g.name, problem: String(e.message).replace(/\.$/, '') })); } })();
  for (const k of ['length', 'width', 'height', 'wall', 'floor']) need(num(f[k], 1e-6, 1e6), 'boxlid.file.bad.size');
  need(num(f.radius, 0, 1e6) && num(f.thick, 1e-6, 1e5) && num(f.depth, 1e-6, 1e5) && num(f.clearance, 0, 100) && num(f.gap, 0, 1e6), 'boxlid.file.bad.size');
  need(Array.isArray(f.faces) && f.faces.length <= 1 && f.faces.every((r) => r && goodName(r.name) && nameFeatures(r.name).every((x) => c.ids.has(x))), 'boxlid.file.bad.rim');
  need(f.mode !== 'opening' || f.faces.length === 1, 'boxlid.file.bad.rim');
  // 0.14 MW.462: the screw-in style's fields (only a screw style carries them)
  const sx = {};
  if (f.style === 'screw') {
    for (const k of SCREW_KEYS) if (f[k] !== undefined) sx[k] = f[k];
    need(screwFieldsOk(sx), 'boxlid.file.bad.screw');
  } else need(SCREW_KEYS.every((k) => f[k] === undefined), 'boxlid.file.bad.screw');
  for (const k of SCREW_KEYS) delete g[k];
  Object.assign(g, sx);
  // 0.13 MW.94: screw posts and board mounts; a file from before them has none (a reader that does not know them ignores them)
  const dflt = BOXLID_DEFAULTS.boxlid();
  const px = {};
  for (const k of ['posts', 'postD', 'postScrew', 'postHole', 'postHoleD', 'postDepth', 'lidHole', 'mountH', 'mountD', 'mountHole', 'mountHoleD', 'mountDepth']) px[k] = f[k] === undefined ? dflt[k] : f[k];
  need(BOXLID_POSTS.includes(px.posts) && BOXLID_POST_HOLES.includes(px.postHole) && BOXLID_LID_HOLES.includes(px.lidHole) && BOXLID_POST_HOLES.includes(px.mountHole) && typeof px.postScrew === 'string' && !!SCREWS[px.postScrew], 'boxlid.file.bad.posts');
  need(['postD', 'postHoleD', 'postDepth', 'mountH', 'mountD', 'mountHoleD', 'mountDepth'].every((k) => num(px[k], 1e-6, 1e5)), 'boxlid.file.bad.posts');
  const mounts = f.mounts === undefined ? [] : f.mounts;
  need(Array.isArray(mounts) && mounts.length <= 6 && mounts.every((q) => Array.isArray(q) && q.length === 2 && q.every((v) => num(v, -1e9, 1e9))), 'boxlid.file.bad.posts');
  Object.assign(g, px, { mounts: mounts.map((q) => [...q]) });
  Object.assign(g, {
    mode: f.mode, style: f.style, plane, at: [...f.at], angle: f.angle ?? 0, length: f.length, width: f.width, height: f.height, wall: f.wall, floor: f.floor,
    radius: f.radius, thick: f.thick, depth: f.depth, clearance: f.clearance, gap: f.gap,
    faces: f.faces.map((r) => ({ name: r.name, ...(Array.isArray(r.at) && r.at.length === 3 && r.at.every((v) => num(v, -1e9, 1e9)) ? { at: [...r.at] } : {}) })),
  });
}

/** Feature ids a boxlid depends on: the face its plane sits on, and the rim it was made from. (`faces` is read by part.js's dependsOn.) */
export function boxlidDeps(f, nameFeatures) {
  if (f.type !== 'boxlid' || !f.plane) return [];
  const d = new Set();
  if (f.plane.kind === 'face') { d.add(f.plane.feature); if (f.plane.name) nameFeatures(f.plane.name).forEach((x) => d.add(x)); }
  return [...d];
}

export const usesBoxlid = (part) => part.features.some((f) => f.type === 'boxlid');
/** 0.14 MW.462: a screw-in lid (an older PartCraft would refuse the style as damaged, so the file says its version). */
export const usesBoxScrew = (part) => part.features.some((f) => f.type === 'boxlid' && f.style === 'screw');
/** The screw fields with their starting values filled in. */
export const screwOf = (f) => ({ ...SCREW_DEFAULTS, ...Object.fromEntries(SCREW_KEYS.filter((k) => f[k] !== undefined).map((k) => [k, f[k]])) });
