/* SPDX-License-Identifier: Apache-2.0 */
/**
 * render-lighting.js — 0.15: PartCraft Render's lighting of your own: built-in sky pictures made by this code (no downloaded
 * images), lamps a person adds, and saved lighting sets. DOM-free, no three.js. The ready five sets stay in render-finishes.js.
 * The sky pictures are our own choices of how a studio or a sky looks: they are not measured light.
 *
 *   SKY_PICTURES ['softboxes', 'clear', 'overcast', 'sunset']; OWN_SKY = 'own'
 *   skyExposure(id) → stops the sky adds; skyRadiance(id, az, el) → [r, g, b] linear Rec.709 (degrees; az from the camera's
 *       own direction, positive to the right, el above the horizon)
 *   skyImage(id, w = 512, h = 256) → { width, height, data: Float32Array RGBA } as lib/exr reads a panorama (top row = zenith),
 *       laid out so that with envRotation = skyRotation(camAz, turn) the az above is from the camera
 *   skyRotation(camAzRadians, turnDeg) → whole degrees in −180 … 180
 *   cleanLamp(raw) → lamp; cleanLamps(raw) → lamps (≤ MAX_LAMPS); newLamp(name)
 *   lampRig(lamps, camAz, center, { hq }) → renderer lamps (only the ones switched on)
 *   cleanSet(raw) → saved set | null; readSets(raw) → sets (unique names, ≤ MAX_SETS)
 *   setsFile(sets) → file text; readSetsFile(text) → sets (throws Error code 'lighting_file')
 */
import { cleanSoftness, cleanWarmth } from './render/light-tune.js';

export const SKY_PICTURES = Object.freeze(['softboxes', 'clear', 'overcast', 'sunset']);
export const OWN_SKY = 'own';
export const MAX_LAMPS = 8;
export const MAX_SETS = 40;
export const FILE_KIND = 'partcraft-lighting';
export const SIZE_W = 512, SIZE_H = 256;

const RAD = Math.PI / 180;
const unit = (az, el) => [Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Degrees between two unit vectors. */
const angle = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / RAD;

/** A rectangular soft box: its middle (az, el), its width and height as seen from the part (degrees), its radiance. */
function softBox(az, el, w, h, L) {
  const c = unit(az, el), r = [Math.cos(az * RAD), 0, -Math.sin(az * RAD)];
  const u = [c[1] * r[2] - c[2] * r[1], c[2] * r[0] - c[0] * r[2], c[0] * r[1] - c[1] * r[0]];
  const hx = Math.tan((w / 2) * RAD), hy = Math.tan((h / 2) * RAD);
  return (d, out) => {
    const z = dot(d, c);
    if (z <= 0) return;
    const x = Math.abs(dot(d, r) / z) / hx, y = Math.abs(dot(d, u) / z) / hy;
    const k = (1 - smooth(0.82, 1.08, x)) * (1 - smooth(0.82, 1.08, y));
    if (k > 0) for (let i = 0; i < 3; i++) out[i] += L[i] * k;
  };
}
const BOXES = [softBox(-42, 42, 50, 36, [6.5, 6.3, 6]), softBox(68, 18, 26, 58, [2.2, 2.3, 2.5]), softBox(158, 34, 84, 13, [5, 5, 5.2]), softBox(0, 88, 62, 62, [1.5, 1.5, 1.5])];

/** The sun of a sky picture: a disc of `radius` degrees and a glow round it. */
function sunAt(d, dir, radius, disc, glow, spread, out) {
  const g = angle(d, dir), k = 1 - smooth(radius * 0.8, radius * 1.2, g), halo = Math.exp(-g / spread);
  for (let i = 0; i < 3; i++) out[i] += disc[i] * k + glow[i] * halo;
}
const CLEAR_SUN = unit(38, 40), SUNSET_SUN = unit(72, 7);

const SKY = {
  softboxes: { exposure: 0, at(d) {
    const out = d[1] >= 0 ? mix([0.16, 0.16, 0.17], [0.3, 0.3, 0.31], d[1]) : mix([0.16, 0.16, 0.17], [0.09, 0.088, 0.085], Math.min(1, -d[1] * 2));
    for (const box of BOXES) box(d, out);
    return out;
  } },
  clear: { exposure: 0, at(d) {
    if (d[1] < 0) return mix([0.5, 0.52, 0.56], [0.2, 0.17, 0.13], smooth(0, 0.12, -d[1]));
    const out = mix([0.72, 0.82, 0.98], [0.16, 0.33, 0.78], Math.sqrt(d[1]));
    sunAt(d, CLEAR_SUN, 1.6, [1300, 1220, 1080], [0.9, 0.82, 0.68], 9, out);
    return out;
  } },
  overcast: { exposure: 0, at(d) {
    const zenith = [1.18, 1.21, 1.27], L = zenith.map((v) => (v * (1 + 2 * Math.max(0, d[1]))) / 3);
    return d[1] >= 0 ? L : mix(L, [0.19, 0.18, 0.16], smooth(0, 0.1, -d[1]));
  } },
  sunset: { exposure: 0.5, at(d) {
    const flat = Math.hypot(d[0], d[2]) || 1, toSun = (d[0] * SUNSET_SUN[0] + d[2] * SUNSET_SUN[2]) / (flat * Math.hypot(SUNSET_SUN[0], SUNSET_SUN[2]));
    const near = Math.pow((toSun + 1) / 2, 3), horizon = mix([0.34, 0.24, 0.36], [1.5, 0.62, 0.2], near);
    if (d[1] < 0) return mix(horizon.map((v) => v * 0.35), [0.07, 0.055, 0.05], smooth(0, 0.15, -d[1]));
    const out = mix(horizon, [0.09, 0.15, 0.36], Math.pow(d[1], 0.45));
    sunAt(d, SUNSET_SUN, 2.2, [800, 385, 125], [1.6, 0.7, 0.2], 11, out);
    return out;
  } },
};

export const skyExposure = (id) => SKY[id]?.exposure ?? 0;
export function skyRadiance(id, az, el) { return (SKY[id] || SKY.softboxes).at(unit(az, el)); }

const made = new Map();
/** The picture: column i looks at az = (i + ½)·360/w + 90 from the camera when turned by skyRotation(camAz, 0); row 0 is the zenith. */
export function skyImage(id, w = SIZE_W, h = SIZE_H) {
  const key = id + ' ' + w + ' ' + h;
  let img = made.get(key);
  if (img) return img;
  const data = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const el = 90 - ((j + 0.5) * 180) / h;
    for (let i = 0; i < w; i++) {
      const c = skyRadiance(id, ((i + 0.5) * 360) / w + 90, el), o = (j * w + i) * 4;
      data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 1;
    }
  }
  img = { width: w, height: h, data };
  made.set(key, img);
  return img;
}
/** The renderer's envRotation that keeps a sky picture where it was around the camera, turned `turnDeg` to the right. */
export function skyRotation(camAz, turnDeg) {
  const a = Math.round(camAz / RAD + (Number(turnDeg) || 0));
  return ((((a + 180) % 360) + 360) % 360) - 180;
}

// ---------------------------------------------------------------- lamps of your own
const clamp = (v, lo, hi, d) => { const n = v === null || v === '' ? NaN : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '');
/** Sizes and distance in part radii (the model fits a sphere of radius 1), angles in degrees. */
export const LAMP_LIMITS = Object.freeze({ size: [0.05, 6], lumens: [0, 20000], dist: [1.2, 8], el: [-10, 89], az: [-180, 180] });
export const LAMP_DEFAULT = Object.freeze({ name: '', shape: 'rect', w: 1.5, h: 1, lumens: 2000, color: '#ffffff', dist: 2.5, el: 45, az: 45, from: 'part', on: true });
export function cleanLamp(raw) {
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}, L = LAMP_LIMITS, D = LAMP_DEFAULT;
  const color = typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color) ? o.color.toLowerCase() : D.color;
  return { name: text(o.name, 40), shape: o.shape === 'round' ? 'round' : 'rect', w: clamp(o.w, ...L.size, D.w), h: clamp(o.h, ...L.size, D.h),
    lumens: clamp(o.lumens, ...L.lumens, D.lumens), color, dist: clamp(o.dist, ...L.dist, D.dist), el: clamp(o.el, ...L.el, D.el), az: clamp(o.az, ...L.az, D.az),
    from: o.from === 'view' ? 'view' : 'part', on: o.on !== false };
}
export const cleanLamps = (raw) => (Array.isArray(raw) ? raw.slice(0, MAX_LAMPS).map(cleanLamp) : []);
export const newLamp = (name) => cleanLamp({ ...LAMP_DEFAULT, name });

/**
 * The lamps as the renderer reads them, aimed at `center`. A round lamp is a disc for the path tracer and a ball of light for
 * the fast engine; both give the same light straight ahead as a rectangle of the same lumens (the renderer spreads a disc's
 * or a ball's lumens all round, so they are given four times the figure).
 */
export function lampRig(lamps, camAz = 0, center = [0, 1, 0], { hq = false } = {}) {
  return cleanLamps(lamps).filter((x) => x.on && x.lumens > 0).map((x, i) => {
    const az = (x.from === 'view' ? camAz : 0) + x.az * RAD, el = x.el * RAD;
    const d = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    const base = { name: 'own-' + (i + 1), p: d.map((v, k) => center[k] + v * x.dist), dir: d.map((v) => -v), color: x.color, on: true };
    if (x.shape === 'round') return { ...base, kind: hq ? 'disc' : 'point', lumens: x.lumens * 4, size: [x.w, x.w] };
    return { ...base, kind: 'area', lumens: x.lumens, size: [x.w, x.h] };
  });
}

// ---------------------------------------------------------------- saved sets
export const cleanSky = (v) => (v === OWN_SKY || SKY_PICTURES.includes(v) ? v : '');
/** A saved set keeps the ready set under it, the sky (of your own picture: its file name only), turn, brightness, ground, lamps. */
export function cleanSet(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = text(raw.name, 60);
  if (!name) return null;
  const b = Number(raw.brightness);
  const sky = cleanSky(raw.sky);
  return { name, lighting: text(raw.lighting, 40) || 'softbox', sky, skyFile: sky === OWN_SKY ? text(raw.skyFile, 120) : '',
    skyTurn: Math.round(clamp(raw.skyTurn, -180, 180, 0)), brightness: Number.isFinite(b) ? Math.min(2, Math.max(-2, Math.round(b * 2) / 2)) : 0,
    warmth: cleanWarmth(raw.warmth), softness: cleanSoftness(raw.softness),   // MW.1559: a set from before them loads with 6500 K and 50
    ground: raw.ground !== false, lamps: cleanLamps(raw.lamps) };
}
export function readSets(raw) {
  const out = new Map();
  for (const r of Array.isArray(raw) ? raw : []) {
    const s = cleanSet(r);
    if (s && (out.has(s.name) || out.size < MAX_SETS)) out.set(s.name, s);
  }
  return [...out.values()];
}
export const setsFile = (sets) => JSON.stringify({ kind: FILE_KIND, version: 1, sets: readSets(sets) }, null, 1) + '\n';
export function readSetsFile(source) {
  let o = null;
  try { o = JSON.parse(source); } catch { /* not JSON */ }
  const sets = o && o.kind === FILE_KIND ? readSets(o.sets) : [];
  if (!sets.length) throw Object.assign(new Error('not a lighting file'), { code: 'lighting_file' });   // i18n-ignore: an error code the panel words
  return sets;
}
