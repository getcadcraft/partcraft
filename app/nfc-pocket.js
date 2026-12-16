/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: labels go through t(); the rest are identifiers. */
/**
 * nfc-pocket.js — 0.15 MW.671: the Printed hardware NFC tag pocket (DOM-free). Sizes, checks, and the pass that runs after a rebuild:
 * the pause height for dropping the tag in, whether the pocket is still closed, and how close any metal sits.
 *
 *   nfcpocket: tagSize 'r25' | 'r30' | 'r35' | 's25' | 'c25' | 'c30' | 'custom', tagShape 'round' | 'square', tagD (diameter or side), tagT (tag thickness),
 *              clearance (added to the width), headroom (added to the depth), coverLayers (whole layers over the tag), layer (layer height), metalGap (warn
 *              about metal closer than this), wall (the least wall beside and under the pocket). Always a Cut into the face it stands on.
 *
 * The pocket starts coverLayers x layer under the face. The pause height is the pocket's ceiling measured from the lowest point of the part in the
 * direction of that face, i.e. printed with that face up. (hardware-mesh.js builds the solid; the 3D Print stage finds the same ceiling by itself.)
 */
import * as V from './vec.js';
import { t } from './i18n.js';

/** Our own starting sizes (mm) for common tags: stickers about 0.3 to 1 mm thick (room for the thickest), coins about 2 mm. */
export const NFC_SIZES = {
  r25: { tagShape: 'round', tagD: 25, tagT: 1 }, r30: { tagShape: 'round', tagD: 30, tagT: 1 }, r35: { tagShape: 'round', tagD: 35, tagT: 1 },
  s25: { tagShape: 'square', tagD: 25, tagT: 1 }, c25: { tagShape: 'round', tagD: 25, tagT: 2 }, c30: { tagShape: 'round', tagD: 30, tagT: 2 },
};
export const NFC_SIZE_KEYS = [...Object.keys(NFC_SIZES), 'custom'];
export const NFC_SHAPES = ['round', 'square'];
export const NFC_KINDS = ['nfcpocket'];
export const NFC_FIELDS = ['tagD', 'tagT', 'clearance', 'headroom', 'coverLayers', 'layer', 'metalGap', 'wall'];
export const NFC_DEFAULTS = { op: 'cut', tagSize: 'r25', tagShape: 'round', tagD: 25, tagT: 1, clearance: 0.4, headroom: 0.2, coverLayers: 3, layer: 0.2, metalGap: 10, wall: 1.2 };
export const NFC_MAX_LAYERS = 100;

const R9 = (v) => Math.round(v * 1e9) / 1e9;
const mm = (v) => String(Math.round(v * 1000) / 1000);

/** The pocket's sizes (mm): width (diameter or side), height, the cover over it, and the depth of its ceiling (`top`) and floor (`depth`) under the face. */
export function nfcGeometry(f) {
  const width = R9(f.tagD + f.clearance), h = R9(f.tagT + f.headroom), cover = R9(f.coverLayers * f.layer);
  return { width, h, cover, top: cover, depth: R9(cover + h), volume: (f.tagShape === 'square' ? width * width : Math.PI / 4 * width * width) * h };
}

export function nfcProblem(f, pos, nn) {
  if (!NFC_SIZE_KEYS.includes(f.tagSize) || !NFC_SHAPES.includes(f.tagShape)) return ['hardware.err.kind'];
  if (!(pos(f.tagD) && pos(f.tagT) && nn(f.clearance) && nn(f.headroom) && pos(f.layer) && pos(f.metalGap))) return ['hardware.err.positive'];
  if (!(Number.isInteger(f.coverLayers) && f.coverLayers >= 1 && f.coverLayers <= NFC_MAX_LAYERS)) return ['hardware.err.nfc_layers', { max: NFC_MAX_LAYERS }];
  return null;
}

/** Height `z` (mm above the print bed) of the pocket's ceiling → the pause: how many whole layers are printed by then, and whether the ceiling falls on a layer edge. */
export function nfcPause(z, layer) {
  const n = Math.floor(z / layer + 1e-3);
  return { z: Math.round(z * 1e4) / 1e4, layer: n, whole: Math.abs(z / layer - n) < 1e-3 };
}

/* ----- metal ----- */
const METAL_WORDS = ['metal', 'metallic', 'steel', 'stainless', 'aluminium', 'aluminum', 'brass', 'copper', 'bronze', 'iron', 'titanium', 'zinc', 'nickel', 'magnet'];
const METAL_MATERIALS = ['steel', 'ss304', 'al6061', 'ti64'];

/** Whether a name a person typed says metal: whole words (a plural s allowed), in English or in the app's language. */
export function metalNamed(name) {
  if (!name) return false;
  const own = String(t('hardware.nfc.metal_words')).split(',').map((w) => w.trim().toLowerCase()).filter((w) => w && !w.includes('.'));
  const words = String(name).toLowerCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean);
  const all = new Set([...METAL_WORDS, ...own]);
  return words.some((w) => all.has(w) || (w.endsWith('s') && all.has(w.slice(0, -1))));
}

export const metalMaterial = (m) => !!m && (METAL_MATERIALS.includes(m.id) || metalNamed(m.name));

/** The metal in the part: [{id, name, solids}] from the magnet pockets, insert holes, anything named as metal, and patterns or mirrors of those. */
function metalItems(ctx, part) {
  const out = [], ids = new Set();
  for (const g of part.features) {
    const r = ctx.results.get(g.id), tools = ctx.tools.get(g.id);
    if (!r || r.status !== 'ok' || !tools?.length || (g.type === 'hardware' && g.kind === 'nfcpocket')) continue;
    const metal = (g.type === 'hardware' && g.kind === 'magnetpocket') || (g.type === 'hole' && g.kind === 'insert')
      || metalNamed(g.name) || metalNamed(part.bodyInfo?.[g.id]?.name) || (g.solids || []).some((s) => metalNamed(s.name))
      || (g.seeds || []).some((s) => ids.has(typeof s === 'string' ? s : s?.id));
    if (!metal) continue;
    ids.add(g.id);
    const name = g.type === 'hardware' ? t('hardware.ui.kind.' + g.kind) + ' (' + g.name + ')' : g.name;
    out.push({ id: g.id, name, solids: tools.map((tl) => tl.m) });
  }
  return out;
}

/**
 * After a mesh rebuild: for every NFC pocket that built, put the pause height, the closed-pocket check and the metal found nearby into its result
 * (info.nfc) and say what is wrong as its warning. Runs after every feature, so metal added later in the history counts too.
 */
export function nfcAfter(ctx, part, mesh) {
  const list = part.features.filter((f) => f.type === 'hardware' && f.kind === 'nfcpocket' && ctx.results.get(f.id)?.status === 'ok' && ctx.results.get(f.id).info?.nfc);
  if (!list.length || !mesh) return;
  const M = ctx.M, T = ctx.T, metals = metalItems(ctx, part);
  for (const f of list) {
    const r = ctx.results.get(f.id), at = r.info.nfc, g = nfcGeometry(f), pocket = ctx.tools.get(f.id)?.[0]?.m;
    if (!pocket) continue;
    const n = at.n, P = mesh.positions;
    let bed = Infinity;
    for (let i = 0; i < P.length; i += 3) bed = Math.min(bed, P[i] * n[0] + P[i + 1] * n[1] + P[i + 2] * n[2]);
    const pause = nfcPause(V.dot(at.o, n) - g.cover - bed, f.layer);

    // closed: the pocket grown a little is still wholly inside the part (grown by the least wall beside and below, for "thin")
    const ez = V.mul(n, -1), ex = at.x, ey = V.cross(ez, ex), place = V.basisMatrix(ex, ey, ez, at.o);
    const grown = (side, up, down) => {
      const w = g.width / 2 + side, z0 = g.cover - up, h = g.depth + down - z0;
      const local = f.tagShape === 'square' ? T(T(M.Manifold.cube([2 * w, 2 * w, h])).translate([-w, -w, z0])) : T(T(M.Manifold.cylinder(h, w, w, 128)).translate([0, 0, z0]));
      return T(local.transform(place));
    };
    const outside = (m) => T(T(m.subtract(ctx.body)).subtract(pocket)).volume() > 1e-3;   // the pocket itself is a void in the body
    const wall = Math.max(f.wall - 1e-3, 0.02);
    const state = !ctx.body || outside(grown(0.02, 0.02, 0.02)) ? 'open' : outside(grown(wall, 0, wall)) ? 'thin' : 'ok';

    const near = [];
    for (const item of metals) {
      let gap = Infinity;
      for (const m of item.solids) {
        const d = T(pocket.intersect(m)).volume() > 1e-6 ? 0 : pocket.minGap(m, f.metalGap + 1);
        gap = Math.min(gap, d);
      }
      if (gap < f.metalGap - 1e-4) near.push({ id: item.id, name: item.name, gap: Math.round(gap * 1000) / 1000 });
    }
    near.sort((a, b) => a.gap - b.gap);
    const material = metalMaterial(part.material) ? String(part.material.name || part.material.id) : null;

    const warns = r.warning ? [r.warning] : [];
    if (state !== 'ok') warns.push(t('hardware.warn.nfc_' + state, { wall: mm(f.wall) }));
    warns.push(...nfcMetalWords({ near, material, min: f.metalGap }));
    ctx.results.set(f.id, { ...r, info: { ...r.info, nfc: { ...at, pause, state, near, material, min: f.metalGap } }, ...(warns.length ? { warning: warns.join(' ') } : {}) });
  }
}

/** The metal warnings in words, for a pocket's `info.nfc`. */
export function nfcMetalWords(i) {
  const out = [];
  if (i.near.length) {
    const c = i.near[0];
    out.push(t('hardware.warn.nfc_metal', { name: c.name, gap: mm(c.gap), min: mm(i.min) }));
    if (i.near.length > 1) out.push(t('hardware.warn.nfc_metal_more', { n: i.near.length - 1, min: mm(i.min) }));
  }
  if (i.material) out.push(t('hardware.warn.nfc_material', { material: i.material }));
  return out;
}

/** The pause in words (the panel and the Print check). */
export const nfcPauseWords = (p) => t(p.whole ? 'hardware.ui.nfc_pause' : 'hardware.ui.nfc_pause_between', { at: mm(p.z), layer: p.layer });

export const usesNfcPocket = (part) => part.features.some((f) => f.type === 'hardware' && f.kind === 'nfcpocket');
