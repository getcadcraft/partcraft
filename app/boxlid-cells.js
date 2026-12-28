/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: message keys only; the words go through t() where they are shown. */
/**
 * boxlid-cells.js — 0.16 MW.908: compartments in the box of Box and lid, and separate lids for them (DOM-free). Our own design.
 *
 *   boxlid (sizes mode only, every key optional and written only when it is not at its start value)
 *     cellsL, cellsW   compartments along the length and across the width, 1 to 12 (start 1)
 *     divider          thickness of the walls between them (start: the box wall)
 *     lids             'one' (start) | 'each' (one lid for each compartment) | 'group' (one for every `lidGroup` along the length)
 *     lidGroup         2 to 12 (start 2), only with lids 'group'; the last group may be smaller
 *   0.16 MW.1606: lids 'doors' is two lids, cut along the middle of the box parallel to the long walls whatever the compartments are,
 *   each hinged on its own long wall (lidHinge must be on).
 *     doorGap          the space between the two doors, 0.2 to 3 mm (start LID_GAP), only with lids 'doors'
 *
 * The box frame is the one of boxlid-mesh.js: its centre at (0, 0), x along the length. A lid of a group covers `lidGroup` compartments
 * along the length by one across the width. Its footprint ends LID_GAP / 2 short of the divider's middle on each inner side and at the
 * outside of the box on each outer side.
 */
export const BOXLID_LIDS = ['one', 'each', 'group', 'doors'];
export const CELL_KEYS = ['cellsL', 'cellsW', 'divider', 'lids', 'lidGroup', 'doorGap'];
/** 0.16 MW.1606: the range of the gap between two doors, mm. */
export const DOOR_GAP_MIN = 0.2, DOOR_GAP_MAX = 3;
export const CELLS_MAX = 12;
/** The space between two neighbouring lids, mm. */
export const LID_GAP = 0.3;
/** The thinnest divider, mm (the least wall of the other parts of the box). */
export const LEAST_DIVIDER = 0.6;
/** The least room between separate lids in the row they print in, mm (pieces must never touch). */
export const LEAST_ROW_GAP = 0.1;

/** The compartment settings with their start values filled in, and the inside size [iL, iW] of one compartment. */
export function cellsOf(f) {
  const nL = f.cellsL ?? 1, nW = f.cellsW ?? 1, d = f.divider ?? f.wall, lids = f.lids ?? 'one';
  return { nL, nW, d, lids, gap: lids === 'doors' ? (f.doorGap ?? LID_GAP) : LID_GAP, group: lids === 'group' ? (f.lidGroup ?? 2) : 1,
    iL: (f.length - 2 * f.wall - (nL - 1) * d) / nL, iW: (f.width - 2 * f.wall - (nW - 1) * d) / nW };
}
export const hasDividers = (f) => f.mode !== 'opening' && ((f.cellsL ?? 1) > 1 || (f.cellsW ?? 1) > 1);
export const separateLids = (f) => f.mode !== 'opening' && (f.lids ?? 'one') !== 'one';
export const isDoors = (f) => f.mode !== 'opening' && f.lids === 'doors';   // 0.16 MW.1606

/** The span [from, to] of compartment i of n (inside, between the walls), on an axis of length `outer`. */
const span = (i, inner, d, outer, wall) => { const a = -outer / 2 + wall + i * (inner + d); return [a, a + inner]; };

/** The dividers as rectangles [x0, x1, y0, y1], running `over` into the walls they join. */
export function dividerRects(f, over = 0) {
  const c = cellsOf(f), hx = f.length / 2 - f.wall + over, hy = f.width / 2 - f.wall + over, out = [];
  for (let i = 0; i + 1 < c.nL; i++) { const x = span(i, c.iL, c.d, f.length, f.wall)[1]; out.push([x, x + c.d, -hy, hy]); }
  for (let j = 0; j + 1 < c.nW; j++) { const y = span(j, c.iW, c.d, f.width, f.wall)[1]; out.push([-hx, hx, y, y + c.d]); }
  return out;
}

/**
 * The separate lids, seated, in the order of the compartments (along the length first, then across the width):
 * [{ foot: [x0, x1, y0, y1], cells: [[x0, x1, y0, y1], ...] }]. Empty for one lid.
 */
export function lidPieces(f) {
  if (!separateLids(f)) return [];
  const c = cellsOf(f), step = c.lids === 'group' ? c.group : 1, out = [];
  if (c.lids === 'doors') {   // 0.16 MW.1606: the -y door, then the +y door; each half of the outside, half the gap short of the middle
    const hx = f.length / 2, hy = f.width / 2, ix = hx - f.wall, iy = hy - f.wall, g = c.gap / 2;
    return [{ foot: [-hx, hx, -hy, -g], cells: [[-ix, ix, -iy, -g]] }, { foot: [-hx, hx, g, hy], cells: [[-ix, ix, g, iy]] }];
  }
  for (let i0 = 0; i0 < c.nL; i0 += step) {
    const i1 = Math.min(i0 + step, c.nL) - 1;
    for (let j = 0; j < c.nW; j++) {
      const [ya, yb] = span(j, c.iW, c.d, f.width, f.wall);
      const cells = [];
      for (let i = i0; i <= i1; i++) cells.push([...span(i, c.iL, c.d, f.length, f.wall), ya, yb]);
      const foot = [
        i0 === 0 ? -f.length / 2 : cells[0][0] - c.d / 2 + LID_GAP / 2,
        i1 === c.nL - 1 ? f.length / 2 : cells[cells.length - 1][1] + c.d / 2 - LID_GAP / 2,
        j === 0 ? -f.width / 2 : ya - c.d / 2 + LID_GAP / 2,
        j === c.nW - 1 ? f.width / 2 : yb + c.d / 2 - LID_GAP / 2,
      ];
      out.push({ foot, cells });
    }
  }
  return out;
}

/** Board mounts and wall posts that a divider would run through. posts: postCentres(f). → [key, values] | null */
function throughProblem(f, posts) {
  const c = cellsOf(f), hl = f.length / 2 - f.wall, hw = f.width / 2 - f.wall;
  const over = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 1e-9;
  const strips = dividerRects(f);
  const vertical = strips.slice(0, c.nL - 1), across = strips.slice(c.nL - 1);
  const hit = (x0, x1, y0, y1) => vertical.some((s) => over(x0, x1, s[0], s[1])) || across.some((s) => over(y0, y1, s[2], s[3]));
  const mounts = f.mounts || [];
  for (let i = 0; i < mounts.length; i++) {
    const x = mounts[i][0] - hl, y = mounts[i][1] - hw, r = f.mountD / 2;
    if (hit(x - r, x + r, y - r, y + r)) return ['boxlid.err.divider_mount', { n: i + 1 }];
  }
  const r = f.postD / 2;
  for (const [px, py] of posts) {   // the post and its web to the wall(s)
    const xs = Math.abs(px) < 1e-9 ? [-r, r] : px > 0 ? [px - r, hl] : [-hl, px + r];
    const ys = Math.abs(py) < 1e-9 ? [-r, r] : py > 0 ? [py - r, hw] : [-hw, py + r];
    if (hit(xs[0], xs[1], ys[0], ys[1])) return ['boxlid.err.divider_post'];
  }
  return null;
}

/** [message key, values] when the compartments and lids cannot be made, else null. Sizes mode; posts: postCentres(f). */
export function cellsProblem(f, posts) {
  const c = cellsOf(f);
  const count = (v, lo) => Number.isInteger(v) && v >= lo && v <= CELLS_MAX;
  if (!(count(c.nL, 1) && count(c.nW, 1) && BOXLID_LIDS.includes(c.lids))) return ['boxlid.err.cells_count', { max: CELLS_MAX }];
  if (c.lids === 'group' && !(count(c.group, 2) && c.group <= c.nL)) return ['boxlid.err.lid_group', { max: c.nL }];
  if (c.lids === 'doors' && !(c.gap >= DOOR_GAP_MIN - 1e-9 && c.gap <= DOOR_GAP_MAX + 1e-9)) return ['boxlid.err.doors_gap_range', { min: DOOR_GAP_MIN, max: DOOR_GAP_MAX }];
  const walls = hasDividers(f);
  if (!walls && c.lids === 'one') return null;
  if (walls) {
    if (!(Number.isFinite(c.d) && c.d >= LEAST_DIVIDER)) return ['boxlid.err.divider_thin', { min: LEAST_DIVIDER }];
    const min = 2 * f.wall + 2 * f.clearance + 1;
    const need = (n) => +(2 * f.wall + n * min + (n - 1) * c.d).toFixed(3);
    if (c.nL > 1 && c.iL < min - 1e-9) return ['boxlid.err.cells_narrow_l', { n: c.nL, min: +min.toFixed(3), size: need(c.nL) }];
    if (c.nW > 1 && c.iW < min - 1e-9) return ['boxlid.err.cells_narrow_w', { n: c.nW, min: +min.toFixed(3), size: need(c.nW) }];
    if (f.style === 'screw') return ['boxlid.err.cells_screw'];
  }
  if (c.lids !== 'one') {
    if (f.style !== 'plug' && f.style !== 'flat' && f.style !== 'cap') return ['boxlid.err.lids_style_2'];   // 0.16 MW.1102: cap too
    if (f.stack || f.seal) return ['boxlid.err.lids_extras_2'];   // 0.16 MW.1102: a latch is allowed (one for each lid)
    if ((f.posts | 0) > 0) return ['boxlid.err.lids_posts'];
  } else if (f.seal && (f.style === 'plug' || f.style === 'both')) return ['boxlid.err.cells_seal'];
  return walls ? throughProblem(f, posts) : null;
}

/** { compartments, inside: [l, w], lids, lidSizes: [[l, w], ...] (seated footprints) } */
export function cellsFacts(f) {
  const c = cellsOf(f), pieces = lidPieces(f);
  return { compartments: c.nL * c.nW, inside: [c.iL, c.iW], lids: pieces.length || 1,
    lidSizes: pieces.length ? pieces.map(({ foot: q }) => [q[1] - q[0], q[3] - q[2]]) : [[f.length, f.width]] };
}

/** Volume of the dividers above the floor, up to `top` (exact while they stay out of the rounded corners). */
export function dividerVolume(f, top) {
  const c = cellsOf(f), h = top - f.floor;
  return ((c.nL - 1) * c.d * (f.width - 2 * f.wall) + (c.nW - 1) * c.d * (f.length - 2 * f.wall) - (c.nL - 1) * (c.nW - 1) * c.d * c.d) * h;
}
