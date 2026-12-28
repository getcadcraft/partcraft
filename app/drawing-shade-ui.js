/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-shade-ui.js (0.16 MW.1051): the pictures of shaded drawing views. The only place with a canvas: drawing-shade.js makes the
 * pixels (DOM-free), this turns them into the JPEG data URL a sheet, the PDF and the SVG take.
 *
 *   shadeProvider({ mesh, faceColors, faceKey, bodyHex }) → (viewId, { basis, s }) → { data, box, stamp } | null
 *
 * mesh() → { positions, indices, triFace?, styles?, triStyle? } of the part as the views see it; faceColors() → ['#rrggbb' | null] per
 * triangle or null (asked only when faceKey(), a short string of what colors which face, changes); bodyHex() → the plain color of the 3D view. data.shadePic is this function: composeSheet asks it for a view that is
 * shaded, so every path that composes a sheet (the screen, a drag, a save) gets the same picture. A picture is made again only when its
 * stamp (the view's axes, scale and the colors) changes; it is kept in memory and never saved in the part file.
 */
import { shadeView, SHADE_PX_PER_PAPER_MM } from './drawing-shade.js';

const rgb = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '')); return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null; };
const r6 = (v) => Math.round(v * 1e6) / 1e6;

/** ImageData-shaped pixels → a JPEG data URL (white background: no alpha), or null where there is no canvas. */
export function jpegOf({ width, height, rgba }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  try {
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext('2d');
    g.putImageData(new ImageData(rgba, width, height), 0, 0);
    const url = canvas.toDataURL('image/jpeg', 0.9);
    return /^data:image\/jpeg;base64,/.test(url) ? url : null;
  } finally { canvas.width = canvas.height = 0; }
}

export function shadeProvider({ mesh, faceColors, faceKey, bodyHex }) {
  const made = new Map();
  let colorsFor = null, colorKey = '';
  const colors = (m, hide) => {
    const key = JSON.stringify([bodyHex?.() || '', faceKey?.() || '']);   // cheap: the list of colored faces as typed, not the per-triangle list
    if (colorsFor === m && colorKey === key) return { list: colors.list, key };
    const own = faceColors?.(hide) || null, body = rgb(bodyHex?.()) || [200, 206, 214];
    const nt = m.indices.length / 3, list = new Array(nt), styles = (m.styles || []).map((x) => rgb(x?.colour));
    for (let t = 0; t < nt; t++) {
      const s = m.triStyle ? m.triStyle[t] : -1;
      list[t] = (own && rgb(own[t])) || (s >= 0 && styles[s]) || body;
    }
    colorsFor = m; colorKey = key; colors.list = list;
    return { list, key };
  };
  return (id, { basis, s, hide = null }) => {
    const m = mesh(hide);   // MW.1580: the part without what this view leaves out
    if (!m?.indices?.length || !basis || !(s > 0)) return null;
    const c = colors(m, hide);
    const stamp = JSON.stringify([...basis.right, ...basis.up, ...basis.dir].map(r6).concat([r6(s), c.key, m.indices.length, hide?.size ? [...hide].sort() : 0]));
    const had = made.get(id);
    if (had?.stamp === stamp) return had;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const r = shadeView({ positions: m.positions, indices: m.indices, colors: c.list }, basis, { pxPerMm: SHADE_PX_PER_PAPER_MM, scale: s });
    const data = jpegOf(r);
    if (!data) return null;
    const pic = { data, box: r.box, stamp, width: r.width, height: r.height, ms: typeof performance !== 'undefined' ? Math.round(performance.now() - t0) : 0 };
    made.set(id, pic);
    return pic;
  };
}
