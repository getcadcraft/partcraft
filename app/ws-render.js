/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ws-render.js — 0.12 ORS4.21: the Render workspace. A picture or a turntable of the part, or of the open assembly, through
 * the renderer ModelCraft and BimCraft use: render/ (canonical in modelcraft/dev/render/, copied by tools/render/sync.mjs):
 * the fast engine (render-core.js renderStill / renderFrames) and the path tracer (render-pt.js pathTraceStill: WebGPU, else
 * WebGL 2). All render settings opens the shared Render dialog (render-ui.js) on the same scene. This file is the panel and
 * the file's data only: finishes and lighting sets are render-finishes.js, the scene is render-pc-scene.js.
 *
 * In the part file: part.studies.render = { finish?, color? } (an assembly keeps it in each of its parts); one undo step.
 * The picture's own choices (lighting, engine, size …) are the person's, kept in this browser, with the lamps they add and the
 * lighting sets they save (render-lighting.js; 0.15 MW.422). A sky picture of their own is held for this visit only.
 * Top level is DOM-free (Node imports it); three.js and the engines load when the first picture is asked for.
 */
import { registerWorkspace } from './workspaces.js';
import { registerStudyReader, setStudy } from './part.js';
import * as RF from './render-finishes.js';
import * as SH from './render-shelf.js';
import * as RL from './render-lighting.js';   // 0.15 MW.422: sky pictures, lamps and saved sets
import { SESSION } from './render/session.js';
import * as DU from './decals-ui.js';   // 0.14 MW.333: decals
import * as DC from './decals-pc.js';
import { gifPalette, gifEncoder } from './gif-write.js';
import { setDocumentMaterials } from './render/materials.js';
import { QUALITY, SIZES, sizeFor } from './render/looks.js';
import { hiddenGeometry } from './bodies.js';
import { kit } from './sim-ui.js';
import { t } from './i18n.js';

const KEY = 'render';
registerStudyReader(KEY, (raw) => RF.readAppearance(raw));

const STORE = 'cc-pc-render';
export const SMALL = { w: 480, h: 320 };
export const ENGINES = ['fast', 'hq'];
export const SIZE_KEYS = ['small', 'view', 'view2', 'hd', 'uhd', 'square'];
export const FRAMES = ['fill', 'sphere'];   // FX.1091: fill the picture / the whole model with room to turn
export const MINUTES = [1, 5, 15, 0];
export const TURN_SECONDS = [4, 8, 12];
export const TURN_FPS = [12, 24, 30];
export const TURN_PASSES = [4, 16, 64];
export const TURN_FORMATS = ['webm', 'mp4', 'png', 'gif'];
export const GIF_WIDTHS = [320, 480, 640];   // MW.158: the longer side of a GIF
export const GIF_MAX_FPS = 15;
export const DEFAULTS = Object.freeze({ lighting: 'softbox', engine: 'fast', quality: 'good', size: 'view', lens: 'perspective', brightness: 0, ground: true, frame: 'fill', exploded: true, minutes: 5, seconds: 8, fps: 24, passes: 16, format: 'webm', gifWidth: 480, sky: '', skyTurn: 0, skyFile: '', horizonFile: '', horizonTurn: 0, horizonTop: 10, lamps: Object.freeze([]), set: '' });

export function cleanChoices(raw) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const one = (v, list, d) => (list.includes(v) ? v : d);
  const b = Number(o.brightness);
  return {
    lighting: RF.lightingById(o.lighting).id, engine: one(o.engine, ENGINES, DEFAULTS.engine), quality: one(o.quality, Object.keys(QUALITY), DEFAULTS.quality),
    size: one(o.size, SIZE_KEYS, DEFAULTS.size), lens: one(o.lens, ['perspective', 'parallel'], DEFAULTS.lens),
    brightness: Number.isFinite(b) ? Math.min(2, Math.max(-2, Math.round(b * 2) / 2)) : 0, ground: o.ground !== false,
    frame: one(o.frame, FRAMES, DEFAULTS.frame), exploded: o.exploded !== false,
    minutes: one(o.minutes, MINUTES, DEFAULTS.minutes), seconds: one(o.seconds, TURN_SECONDS, DEFAULTS.seconds), fps: one(o.fps, TURN_FPS, DEFAULTS.fps),
    passes: one(o.passes, TURN_PASSES, DEFAULTS.passes), format: one(o.format, TURN_FORMATS, DEFAULTS.format),
    gifWidth: one(o.gifWidth, GIF_WIDTHS, DEFAULTS.gifWidth),
    sky: RL.cleanSky(o.sky), skyTurn: Math.round(Math.min(180, Math.max(-180, Number(o.skyTurn) || 0))),
    skyFile: typeof o.skyFile === 'string' ? o.skyFile.slice(0, 120) : '', lamps: RL.cleanLamps(o.lamps), set: typeof o.set === 'string' ? o.set.slice(0, 60) : '',
    // MW.1090: a picture at the horizon (kept for this visit only; the choices keep its name, turn and height)
    horizonFile: typeof o.horizonFile === 'string' ? o.horizonFile.replace(/[\u0000-\u001f]/g, '').slice(0, 120) : '',
    horizonTurn: ((Math.round(Number(o.horizonTurn) || 0) % 360) + 360) % 360, horizonTop: Math.round(Math.min(45, Math.max(2, Number(o.horizonTop) || DEFAULTS.horizonTop))),
  };
}
/** The shared renderer's settings for these choices (looks.js cleanSettings), on top of what the full dialog kept. `sky`: a sky
 *  picture lights this picture (High quality), seen from the camera's azimuth `az`; else the ready set does. */
export function renderSettingsFor(c, base = {}, { sky = false, az = 0 } = {}) {
  const s = RF.lightingSettings(c.lighting, { ...base, mode: c.engine === 'hq' ? 'hq' : 'fast', engine: '', quality: c.quality, size: SIZES[c.size] ? c.size : 'view', minutes: c.minutes });
  const exposure = (v) => Math.min(3, Math.max(-3, v + c.brightness));
  if (!sky) return { ...s, exposure: exposure(s.exposure), ground: s.ground && c.ground };
  return { ...s, sky: 'hdri', horizonName: c.horizonFile, horizonTurn: c.horizonTurn, horizonTop: c.horizonTop, envRotation: RL.skyRotation(az, c.skyTurn), envExposure: 0, exposure: exposure(RL.skyExposure(c.sky)), ground: c.ground };
}
export function pictureSize(c, view) {
  return c.size === 'small' ? { ...SMALL } : sizeFor({ size: c.size }, view.w, view.h);
}
/** MW.158: a GIF's pixels and rate: the picture size made smaller until its longer side fits, at most 15 frames a second.
 *  Fewer frames are drawn, evenly around the turn, so one turn takes the time that was set. */
export function gifPlan(c, size) {
  const k = Math.min(1, c.gifWidth / Math.max(size.w, size.h));
  const fps = Math.min(GIF_MAX_FPS, c.fps);
  return { w: Math.max(1, Math.round(size.w * k)), h: Math.max(1, Math.round(size.h * k)), fps, frames: Math.round(c.seconds * fps) };
}

const S = { host: null, choices: null, dialogSettings: null, running: null, progress: '', result: null, card: null, focus: null, override: null, last: null, sets: null, skyPicture: null, horizonPicture: null, setName: '' };
S.decals = DU._state;   // tests
const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } };
const choices = () => S.choices || (S.choices = cleanChoices(load().choices));
const dialogSettings = () => S.dialogSettings || (S.dialogSettings = load().dialog || {});
const savedSets = () => S.sets || (S.sets = RL.readSets(load().sets));
const persist = () => { try { localStorage.setItem(STORE, JSON.stringify({ choices: choices(), dialog: dialogSettings(), sets: savedSets() })); } catch { /* private window: this visit only */ } };
function change(host, patch) { S.choices = cleanChoices({ ...choices(), ...patch }); persist(); host.renderPanel(); }
/** A change to the lighting itself is no longer the saved set that was picked. */
const LIGHT_KEYS = ['lighting', 'brightness', 'ground', 'sky', 'skyTurn', 'lamps'];
function choose(host, key, value) { change(host, LIGHT_KEYS.includes(key) ? { [key]: value, set: '' } : { [key]: value }); }

// ---------------------------------------------------------------- sky pictures, lamps and saved sets (0.15 MW.422)
export const MAX_SKY_BYTES = 256 * 1024 * 1024;
const skyName = (id) => (id === RL.OWN_SKY ? choices().skyFile || t('pcrender.sky.own') : t('pcrender.sky.' + id));
const skyImg = (id) => (id === RL.OWN_SKY ? S.skyPicture?.img || null : RL.skyImage(id));
/** Does a sky picture light this engine's picture? Only High quality reads one; an own picture must be loaded. */
/** The horizon picture with its turn and height when this visit holds the one the choices name (MW.1090). */
const horizonOf = (c) => (S.horizonPicture && c.horizonFile === S.horizonPicture.name ? { img: S.horizonPicture.img, turn: c.horizonTurn, top: c.horizonTop } : null);
export const skyActive = (c, engine = c.engine) => !!c.sky && engine === 'hq' && (c.sky !== RL.OWN_SKY || !!S.skyPicture);
const lightingName = (c, engine = c.engine) => c.set || (skyActive(c, engine) ? skyName(c.sky) : lightName(c.lighting));
const azimuth = (host) => { const d = viewDir(host); return Math.hypot(d[0], d[2]) > 1e-6 ? Math.atan2(d[0], d[2]) : 0; };

export async function loadSkyPicture(host, file) {
  if (!file) return false;
  if (file.size > MAX_SKY_BYTES) { host.status(t('pcrender.sky.too_big'), true); return false; }
  try {
    const { readHdrImage } = await import('./exr/index.js');
    const img = readHdrImage(new Uint8Array(await file.arrayBuffer()));
    S.skyPicture = { name: file.name, img };
    change(host, { sky: RL.OWN_SKY, skyFile: file.name, set: '' });
    host.status(t('pcrender.sky.loaded', { file: file.name, w: img.width, h: img.height }));
    return true;
  } catch (e) { host.status(t('pcrender.sky.bad', { file: file.name, error: String(e?.message || e) }), true); return false; }
}
export async function loadHorizonPicture(host, file) {
  if (!file) return false;
  try {
    const { readHorizonFile } = await import('./render/horizon-file.js');
    S.horizonPicture = { name: file.name, img: await readHorizonFile(file) };
    change(host, { horizonFile: file.name });
    host.status(t('render.horizon.loaded', { file: file.name, w: S.horizonPicture.img.width, h: S.horizonPicture.img.height }));
    return true;
  } catch (e) {
    host.status(e && ['too_big', 'bad_type'].includes(e.code) ? t('render.horizon.' + e.code) : t('render.horizon.bad', { error: e && e.code === 'pixels' ? t('render.horizon.pixels') : String(e?.message || e) }), true);
    return false;
  }
}
function removeHorizonPicture(host) { S.horizonPicture = null; change(host, { horizonFile: '' }); host.status(t('render.horizon.removed')); }
function applySet(host, set) {
  const { name, ...rest } = set;
  change(host, { ...rest, set: name });
}
export function saveSet(host, name) {
  const c = choices(), set = RL.cleanSet({ ...c, name, skyFile: c.skyFile });
  if (!set) { host.status(t('pcrender.sets.need_name'), true); return false; }
  const list = savedSets().filter((x) => x.name !== set.name);
  if (list.length >= RL.MAX_SETS) { host.status(t('pcrender.sets.full', { n: RL.MAX_SETS }), true); return false; }
  S.sets = [...list, set]; S.setName = '';
  change(host, { set: set.name });
  host.status(t('pcrender.sets.saved', { name: set.name }));
  return true;
}
function deleteSet(host) {
  const name = choices().set;
  S.sets = savedSets().filter((x) => x.name !== name);
  change(host, { set: '' });
  host.status(t('pcrender.sets.deleted', { name }));
}
function saveSetsFile(host) {
  host.downloadBlob(t('pcrender.sets.file') + '.json', new Blob([RL.setsFile(savedSets())], { type: 'application/json' }), 'application/json');
}
export async function loadSetsFile(host, file) {
  if (!file) return false;
  try {
    if (file.size > 1e6) throw Object.assign(new Error('large'), { code: 'lighting_file' });
    const got = RL.readSetsFile(await file.text());
    S.sets = RL.readSets([...savedSets(), ...got]);
    applySet(host, got[0]);
    host.status(t('pcrender.sets.loaded', { n: got.length, name: got[0].name }));
    return true;
  } catch { host.status(t('pcrender.sets.bad_file', { file: file.name }), true); return false; }
}

/** FX.1091: does the assembly show an exploded view now (the Assembly view's own explode state)? */
export const explodedShown = (host) => host.mode === 'assembly' && !!host.assembly()?.exploded;

/** What can be drawn now: the open assembly's parts, or the part. [{ pid, name, part, material, build, copies: [matrix] }]
 *  An exploded view that is shown is drawn as shown (same position along the explosion) while the switch is on. */
export function subjects(host) {
  if (host.mode === 'assembly') {
    const a = host.assembly();
    if (!a) return [];
    const out = [];
    const world = a.exploded && choices().exploded && a.shown ? a.shown : a.world;
    for (const [pid, p] of Object.entries(a.asm.parts)) {
      const build = a.builds.get(pid);
      const copies = a.asm.instances.filter((i) => i.part === pid).map((i) => ({ id: i.id, matrix: world?.get(i.id) || i.place }));
      if (build?.mesh && copies.length) out.push({ pid, name: p.name, part: p.part, material: p.material || p.part.material || null, build, copies });
    }
    return out;
  }
  const mesh = host.regen?.mesh;
  return mesh ? [{ pid: null, name: host.part.name, part: host.part, material: host.part.material || null, build: host.regen, copies: [{ id: null, matrix: null }] }] : [];
}
/** The scene's items and the material entries they need. */
export function sceneItems(list) {
  const items = [], entries = new Map();
  for (const s of list) {
    const a = RF.resolveAppearance(s.part, s.material);
    const entry = RF.materialEntry(a, finishName(a.finish));
    if (entry) entries.set(entry.id, entry);
    const hidden = hiddenGeometry(s.part, s.build)?.faces || null;
    const dec = DC.sceneDecals(s.part, s.build, DU.pixelsFor(s.part));   // MW.333: each placement shows its part's decals
    for (const e of dec.entries) entries.set(e.id, e);
    for (const c of s.copies) items.push({ id: c.id, key: s.pid ?? 'part', mesh: s.build.mesh, matrix: c.matrix, look: RF.lookKey(a), hidden, decals: dec.items });
  }
  return { items, entries: [...entries.values()] };
}
const finishName = (id) => t('pcrender.finish.' + id);
const lightName = (id) => t('pcrender.light.' + id);

/** The view's direction toward the eye (the picture is taken from where the person is looking). */
function viewDir(host) {
  const v = host.view, d = v.camera.position.clone().sub(v.controls.target).normalize();
  return [d.x, d.y, d.z];
}
const viewSize = (host) => { const c = host.view.canvas; return { w: c.clientWidth || 800, h: c.clientHeight || 600 }; };
function section(host) { const s = host.view.section; return s ? { n: s.n, c: s.c } : null; }

async function makeScene(host, { turn = false } = {}) {
  const [{ buildScene }] = await Promise.all([import('./render-pc-scene.js'), DU.preparePictures(subjects(host).map((x) => x.part))]);
  return () => {
    const { items, entries } = sceneItems(subjects(host));
    setDocumentMaterials(entries);
    const c = choices();
    const engine = turn ? 'fast' : c.engine, sky = skyActive(c, engine);
    const rigFor = (az, center) => {
      const set = sky ? { sun: null, lamps: [] } : RF.lightingRig(c.lighting, az, center);
      return { sun: set.sun, lamps: [...set.lamps, ...RL.lampRig(c.lamps, az, center, { hq: engine === 'hq' })] };
    };
    const scene = buildScene(host.THREE, { items, dir: viewDir(host), lens: c.lens, clip: section(host), rigFor, fit: turn ? 'sphere' : c.frame, floor: c.ground && !sky ? RF.floorLook(c.lighting) : null });
    return scene || { items: [], dispose() {} };
  };
}
const baseName = (host) => {
  const a = host.mode === 'assembly' ? host.assembly()?.asm.name : host.part.name;
  return String(a || 'Part').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim() || 'Part';
};

// ---------------------------------------------------------------- the card over the view (the picture, then the video)
const CSS = `
.pc-render-card { position: absolute; inset: .75rem; z-index: 6; display: flex; flex-direction: column; gap: .5rem; padding: .75rem; background: var(--sheet-2, #fff); color: var(--ink, #1d232b); border: 1.5px solid var(--ink, #1d232b); border-radius: 2px; }
.pc-render-pic { flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; }
.pc-render-pic img, .pc-render-pic video, .pc-render-pic canvas { max-width: 100%; max-height: 100%; object-fit: contain; }
.pc-render-foot { display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; }
.pc-render-foot p { flex: 1; min-width: 12rem; margin: 0; }
.pc-render-swatch { display: inline-block; width: 1rem; height: 1rem; border: 1px solid var(--ink, #1d232b); vertical-align: text-bottom; margin-right: .35rem; }
`;
function card(host) {
  if (S.card?.el.isConnected) return S.card;
  const { el } = host;
  const pic = el('div', { className: 'pc-render-pic' }), say = el('p', { dataset: { pcrenderSay: '' }, role: 'status' }), acts = el('span', { className: 'pc-render-foot' });
  const box = el('section', { className: 'pc-render-card', dataset: { pcrenderCard: '' }, 'aria-label': t('pcrender.card.label') }, pic, el('div', { className: 'pc-render-foot' }, say, acts));
  host.view.canvas.parentElement.append(box);
  S.card = { el: box, pic, say, acts };
  return S.card;
}
function closeCard() {
  if (S.result?.url) URL.revokeObjectURL(S.result.url);
  S.result = null;
  S.card?.el.remove(); S.card = null;
}
function cardActions(host, list) {
  const k = kit(host), c = card(host);
  c.acts.replaceChildren(...list.map(([label, fn, data, primary]) => k.btn(label, fn, 'pc-btn btn-xs-cc pc-btn-sm ' + (primary ? 'btn-plot is-primary' : 'btn-line'), { dataset: data })));
}
const stopAction = (host) => [t('pcrender.stop'), () => stop(), { pcrenderStop: '' }];
const stop = () => S.running?.abort();

async function dataUrlOf(blob) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(blob); }); }
/** A finished picture kept for Illustrate, small enough for a manual to take. */
async function keepPicture(blob, name) {
  const bm = await createImageBitmap(blob);
  try {
    const fit = await SH.fitPicture(async (type, quality, factor) => {
      const w = Math.max(1, Math.round(bm.width * factor)), h = Math.max(1, Math.round(bm.height * factor));
      if (type === 'image/png' && factor === 1) return { src: await dataUrlOf(blob), w, h };
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(bm, 0, 0, w, h);
      return { src: cv.toDataURL(type, quality), w, h };
    });
    return fit ? SH.keep({ name, ...fit }) : null;
  } finally { bm.close?.(); }
}

/** MW.182: the tone when a long render ends, by the shared rule (app-busy.js soundJob); a missing or refused sound never changes the render. */
async function startSound() { try { return (await import('./app-busy.js')).soundJob(); } catch { return { end() {} }; } }
function busy(host, on) { if (!on) S.running = null; host.renderPanel(); host.renderAll(); }

export async function renderPicture(host) {
  if (S.running) return null;
  if (!subjects(host).length) { host.status(t('pcrender.nothing')); return null; }
  closeCard();
  const c = choices(), sky = skyActive(c), settings = renderSettingsFor(c, dialogSettings(), { sky, az: azimuth(host) });
  const usedName = lightingName(c);
  const { w, h } = S.override || pictureSize(c, viewSize(host));
  const ctrl = (S.running = new AbortController());
  const k = card(host);
  k.say.textContent = c.engine === 'hq' ? t('pcrender.preparing') : t('pcrender.rendering', { pct: 0 });
  cardActions(host, [stopAction(host)]);
  busy(host, true);
  const snd = await startSound();
  let outcome = 'done', scene = null;
  try {
    scene = (await makeScene(host))();
    const onProgress = (frac, canvas) => {
      k.say.textContent = t('pcrender.rendering', { pct: Math.round(frac * 100) });
      if (canvas && !canvas.isConnected) k.pic.replaceChildren(canvas);
    };
    let r;
    if (c.engine === 'hq') {
      const PT = await import('./render/render-pt.js');
      r = await PT.pathTraceStill(scene, settings, { w, h, signal: ctrl.signal, onProgress, seconds: c.minutes * 60, hdri: sky ? skyImg(c.sky) : null, horizon: sky ? horizonOf(c) : null, webglHdri: true });
      r.release?.();
    } else {
      const RC = await import('./render/render-core.js');
      r = await RC.renderStill(scene, settings, { w, h, signal: ctrl.signal, onProgress });
    }
    S.last = { engine: c.engine === 'hq' ? 'pt-' + r.engine : 'fast', w: r.w, h: r.h, passes: r.passes, ms: r.ms, stopped: !!r.stopped };
    if (!r.blob) { closeCard(); host.status(t('pcrender.stopped_none')); return S.last; }
    const url = URL.createObjectURL(r.blob);
    S.result = { url, blob: r.blob };
    k.pic.replaceChildren(host.el('img', { src: url, alt: t('pcrender.alt', { name: baseName(host) }), width: r.w, height: r.h, dataset: { pcrenderImage: '' } }));
    // the WebGL path tracer draws a pass in tiles, so it can be stopped with a picture but no whole pass: not kept
    const whole = r.passes >= 1;
    const kept = whole && await keepPicture(r.blob, t('pcrender.kept_name', { name: baseName(host), light: usedName }));
    const how = c.engine !== 'hq' ? t('pcrender.how.fast') : r.engine === 'webgpu' ? t('pcrender.how.webgpu') : t('pcrender.how.webgl');
    k.say.textContent = t(whole ? 'pcrender.done' : 'pcrender.done_partial', { w: r.w, h: r.h, n: r.passes, s: (r.ms / 1000).toFixed(1), how }) + (kept ? ' ' + t('pcrender.done_kept') : '');
    cardActions(host, [
      [t('pcrender.save'), () => host.downloadBlob(t('pcrender.file', { name: baseName(host) }) + '.png', r.blob, 'image/png'), { pcrenderSave: '' }, true],
      [t('pcrender.close'), () => closeCard(), { pcrenderClose: '' }],
    ]);
    return S.last;
  } catch (e) {
    closeCard();
    outcome = 'thrown';
    host.status(t('pcrender.failed', { error: String(e?.message || e) }), true);
    return null;
  } finally { scene?.dispose?.(); busy(host, false); snd.end(ctrl.signal.aborted ? 'stopped' : outcome); }
}

export async function renderTurntable(host) {
  if (S.running) return null;
  if (!subjects(host).length) { host.status(t('pcrender.nothing')); return null; }
  closeCard();
  const c = choices(), settings = renderSettingsFor({ ...c, engine: 'fast' }, dialogSettings());
  const size = S.override || pictureSize(c, viewSize(host));
  const gif = c.format === 'gif' ? gifPlan({ ...c, fps: S.override?.fps || c.fps }, size) : null;
  const w = gif ? gif.w : Math.max(2, Math.round(Math.min(1920, size.w) / 2) * 2), h = gif ? gif.h : Math.max(2, Math.round((size.h * Math.min(1, 1920 / size.w)) / 2) * 2);
  const fps = gif ? gif.fps : S.override?.fps || c.fps, frames = S.override?.frames || (gif ? gif.frames : c.seconds * c.fps), passes = S.override?.passes || c.passes;
  const ctrl = (S.running = new AbortController());
  const k = card(host);
  k.say.textContent = t('pcrender.turn.progress', { i: 0, n: frames });
  cardActions(host, [stopAction(host)]);
  busy(host, true);
  const snd = await startSound();
  let outcome = 'done', scene = null, sink = null;
  try {
    const [RC, VID] = await Promise.all([import('./render/render-core.js'), import('./render/video.js')]);
    let kind = 'gif';
    if (!gif) {
      const sup = await VID.videoSupport(w, h, fps);
      kind = c.format === 'png' ? 'png' : sup[c.format] ? c.format : sup.webm ? 'webm' : 'png';
    }
    scene = (await makeScene(host, { turn: true }))();
    sink = gif ? gifSink({ w, h, fps, signal: ctrl.signal, say: (i, n) => { k.say.textContent = t('pcrender.turn.gif.writing', { i, n }); } })
      : await VID.createVideoSink({ kind, w, h, fps });
    const angles = (i) => (2 * Math.PI * i) / frames;   // one full turn; the last frame stops one step short, so it loops
    const r = await RC.renderFrames(scene, settings, {
      w, h, frames, passes, signal: ctrl.signal,
      frameAt: (i) => ({ matrices: scene.frameMatrices(angles(i)) }),
      onFrame: async (i, canvas) => {
        if (!canvas.isConnected) k.pic.replaceChildren(canvas);
        await sink.add(canvas, i);
        k.say.textContent = t('pcrender.turn.progress', { i: i + 1, n: frames });
      },
    });
    S.last = { engine: 'turntable', w, h, frames: r.frames, of: frames, kind, ms: r.ms, stopped: r.stopped };
    if (r.stopped) { sink.abort(); sink = null; closeCard(); host.status(t('pcrender.turn.stopped', { i: r.frames, n: frames })); return S.last; }
    const out = await sink.finish(); sink = null;
    if (out.stopped !== undefined) {   // MW.158: Stop while the GIF was being written
      S.last.stopped = true; closeCard(); host.status(t('pcrender.turn.gif.stopped', { i: out.stopped, n: r.frames })); return S.last;
    }
    S.last.bytes = out.blob.size;
    const url = URL.createObjectURL(out.blob);
    S.result = { url, blob: out.blob };
    if (out.ext === 'gif') k.pic.replaceChildren(host.el('img', { src: url, alt: t('pcrender.turn.gif.alt', { name: baseName(host) }), width: w, height: h, dataset: { pcrenderGif: '' } }));
    else if (out.ext !== 'zip') k.pic.replaceChildren(host.el('video', { src: url, controls: true, loop: true, muted: true, autoplay: true, playsInline: true, dataset: { pcrenderVideo: '' } }));
    const said = { n: r.frames, w, h, s: (r.ms / 1000).toFixed(1) };
    k.say.textContent = out.ext === 'gif' ? t('pcrender.turn.gif.done', { ...said, mb: (out.blob.size / 1e6).toFixed(2) }) : t(out.ext === 'zip' ? 'pcrender.turn.done_zip' : 'pcrender.turn.done', said);
    cardActions(host, [
      [t(out.ext === 'gif' ? 'pcrender.turn.gif.save' : 'pcrender.turn.save'), () => host.downloadBlob(t('pcrender.turn.file', { name: baseName(host) }) + '.' + out.ext, out.blob, out.mime), { pcrenderSave: '' }, true],
      [t('pcrender.close'), () => closeCard(), { pcrenderClose: '' }],
    ]);
    return S.last;
  } catch (e) {
    closeCard();
    outcome = 'thrown';
    host.status(t('pcrender.failed', { error: String(e?.message || e) }), true);
    return null;
  } finally { sink?.abort(); scene?.dispose?.(); busy(host, false); snd.end(ctrl.signal.aborted ? 'stopped' : outcome); }
}

/** MW.158: the turntable's frames kept as pixels, then written as one looping GIF, a frame at a time with a yield so the
 *  progress line moves and Stop answers. The same shape as render/video.js's sink; stopped: n = nothing was made. */
function gifSink({ w, h, fps, signal, say }) {
  const frames = [];
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const rest = () => new Promise((res) => setTimeout(res, 0));
  return {
    async add(canvas) { g.drawImage(canvas, 0, 0, w, h); frames.push(g.getImageData(0, 0, w, h).data); await rest(); },
    async finish() {
      const n = frames.length;
      say(0, n); await rest();
      const enc = gifEncoder({ w, h, palette: gifPalette(frames), delayMs: 1000 / fps });
      for (let i = 0; i < n; i++) {
        if (signal.aborted) return { stopped: i };
        enc.add(frames[i]); frames[i] = null;
        say(i + 1, n); await rest();
      }
      if (signal.aborted) return { stopped: n };
      return { blob: new Blob([enc.finish()], { type: 'image/gif' }), ext: 'gif', mime: 'image/gif' };
    },
    abort() { frames.length = 0; },
  };
}

/** The shared Render dialog (render/render-ui.js: camera, denoise, render elements, queue, other engines) on the same scene. */
async function openSettings(host) {
  if (!subjects(host).length) { host.status(t('pcrender.nothing')); return; }
  const [UI, build] = await Promise.all([import('./render/render-ui.js'), makeScene(host)]);
  const c = choices(), sky = skyActive(c);
  let settings = renderSettingsFor(c, dialogSettings(), { sky, az: azimuth(host) });
  if (sky) { SESSION.hdri = { name: skyName(c.sky), img: skyImg(c.sky) }; settings = { ...settings, hdriName: SESSION.hdri.name }; }
  SESSION.horizon = S.horizonPicture;
  UI.openRenderDialog({
    scene: () => build(),
    viewSize: () => viewSize(host),
    colors: () => [],
    modelSun: () => null,
    settings,
    save: (s) => { S.dialogSettings = s; persist(); },
    download: (blob, name) => host.downloadBlob(name, blob, blob.type),
    fileBase: () => baseName(host),
    viewHints: () => ({ section: !!section(host), inside: false }),
    parent: host.view.canvas.closest('[data-partcraft]') || undefined,
  });
}

// ---------------------------------------------------------------- appearance (in the part file)
export function setAppearance(host, pid, patch) {
  const s = subjects(host).find((x) => x.pid === pid);
  if (!s) return;
  const cur = RF.readAppearance(s.part.studies?.[KEY]) || {};
  const next = patch === null ? null : RF.readAppearance({ ...cur, ...patch });
  const label = t('pcrender.undo.appearance', { name: s.name });
  if (pid === null) host.setStudy(KEY, next, label);
  else host.commitAssembly(label, () => setStudy(host.assembly().asm.parts[pid].part, KEY, next));
  host.renderPanel();
}

function renderPanel(host, box) {
  S.host = host;
  const { el } = host, K = kit(host), c = choices(), list = subjects(host);
  const field = (label, input) => K.field(label, input);
  const select = (options, value, key, data) => K.sel(options.map(([v, l]) => [String(v), l]), String(value), (v) => choose(host, key, typeof value === 'number' ? Number(v) : v), data);

  const look = el('div', { className: 'pc-block' }, el('h3', { className: 'pc-h' }, t('pcrender.appearance')));
  if (!list.length) look.append(el('p', { className: 'pc-note' }, t('pcrender.nothing')));
  for (const s of list) {
    const a = RF.resolveAppearance(s.part, s.material), chosen = RF.readAppearance(s.part.studies?.[KEY]);
    const fromMaterial = RF.finishForMaterial(s.material);
    const sel = el('select', { className: 'pc-select', id: 'pc-render-f-' + (s.pid ?? 'part'), dataset: { pcrenderFinish: s.pid ?? '' } },
      el('option', { value: '', selected: !chosen?.finish }, t('pcrender.finish.from_material', { finish: finishName(fromMaterial.finish) })),
      ...RF.GROUPS.map((g) => el('optgroup', { label: t('pcrender.group.' + g) }, ...RF.FINISHES.filter((f) => f.group === g).map((f) => el('option', { value: f.id, selected: chosen?.finish === f.id }, finishName(f.id))))));
    sel.addEventListener('change', () => setAppearance(host, s.pid, sel.value ? { finish: sel.value, color: undefined } : null));
    const g = el('div', { className: 'pc-props' + (S.focus === s.pid && s.pid !== null ? ' is-current' : ''), dataset: { pcrenderPart: s.pid ?? '' } },
      el('p', { className: 'pc-props-sub span' }, el('span', { className: 'pc-render-swatch', style: 'background:' + a.color, 'aria-hidden': 'true' }),
        s.material ? t('pcrender.part_material', { name: s.name, material: s.material.name }) : t('pcrender.part_no_material', { name: s.name })),
      ...field(t('pcrender.finish'), sel));
    if (RF.finishById(a.finish).colorable) {
      const col = el('input', { type: 'color', className: 'pc-input', id: 'pc-render-c-' + (s.pid ?? 'part'), value: a.color, dataset: { pcrenderColor: s.pid ?? '' } });
      col.addEventListener('change', () => setAppearance(host, s.pid, { color: col.value }));
      g.append(...field(t('pcrender.color'), col));
    }
    if (a.glow) {   // MW.1127: Glowing: a brightness in cd/m² and what the fast render does with it
      const gl = el('input', { type: 'number', className: 'pc-input', min: '10', max: '100000', step: '10', value: String(a.glow), id: 'pc-render-g-' + (s.pid ?? 'part'), 'aria-label': t('pcrender.glow'), title: t('pcrender.glow.tip'), dataset: { pcrenderGlow: s.pid ?? '' } });
      gl.addEventListener('change', () => setAppearance(host, s.pid, { glow: Number(gl.value) }));
      g.append(...field(t('pcrender.glow'), gl), el('p', { className: 'pc-note span' }, t('pcrender.glow.fast')));
    }
    look.append(g);
  }
  look.append(el('p', { className: 'pc-note' }, t('pcrender.appearance.note')));

  const shot = el('div', { className: 'pc-props' },
    ...field(t('pcrender.lighting'), lightingSelect(host, c)),
    ...skyRows(host, K, c),
    ...field(t('pcrender.brightness'), K.num(c.brightness, (v) => choose(host, 'brightness', v), { min: -2, max: 2, data: { pcrenderBrightness: '' } })),
    K.check(t('pcrender.ground'), c.ground, (v) => choose(host, 'ground', v), { dataset: { pcrenderGround: '' } }),
    ...field(t('pcrender.lens'), select(['perspective', 'parallel'].map((v) => [v, t('pcrender.lens.' + v)]), c.lens, 'lens', { pcrenderLens: '' })),
    ...field(t('pcrender.frame'), select(FRAMES.map((v) => [v, t('pcrender.frame.' + v)]), c.frame, 'frame', { pcrenderFrame: '' })),
    ...field(t('pcrender.size'), select(SIZE_KEYS.map((v) => [v, sizeLabel(v, viewSize(host))]), c.size, 'size', { pcrenderSize: '' })),
    ...field(t('pcrender.engine'), select(ENGINES.map((v) => [v, t('pcrender.engine.' + v)]), c.engine, 'engine', { pcrenderEngine: '' })),
    ...field(t('pcrender.quality'), select(Object.keys(QUALITY).map((v) => [v, t('pcrender.quality.' + v, { n: QUALITY[v] })]), c.quality, 'quality', { pcrenderQuality: '' })));
  if (explodedShown(host)) shot.append(K.check(t('pcrender.exploded'), c.exploded, (v) => choose(host, 'exploded', v), { dataset: { pcrenderExploded: '' } }), el('p', { className: 'pc-note span', dataset: { pcrenderExplodedNote: '' } }, t('pcrender.exploded.note')));
  if (c.engine === 'hq') shot.append(...field(t('pcrender.limit'), select(MINUTES.map((v) => [v, v ? t('pcrender.minutes', { n: v }) : t('pcrender.minutes.none')]), c.minutes, 'minutes', { pcrenderMinutes: '' })));
  const goRow = el('div', { className: 'pc-actions' },
    K.btn(t('pcrender.go'), () => renderPicture(host), 'pc-btn btn-plot btn-xs-cc is-primary', { dataset: { pcrenderGo: '' }, disabled: !!S.running || !list.length }),
    K.btn(t('pcrender.all_settings'), () => openSettings(host), 'pc-btn btn-line btn-xs-cc', { dataset: { pcrenderAll: '' }, disabled: !!S.running || !list.length }));
  const pic = el('div', { className: 'pc-block' }, el('h3', { className: 'pc-h' }, t('pcrender.picture')), shot, goRow,
    el('p', { className: 'pc-note' }, c.engine === 'hq' ? t('pcrender.engine.hq.note') : t('pcrender.engine.fast.note')));
  if (section(host)) pic.append(el('p', { className: 'pc-note' }, t('pcrender.section_note')));

  const turn = el('div', { className: 'pc-props' },
    ...field(t('pcrender.turn.seconds'), select(TURN_SECONDS.map((v) => [v, t('pcrender.turn.seconds.n', { n: v })]), c.seconds, 'seconds', { pcrenderSeconds: '' })),
    ...field(t('pcrender.turn.fps'), select(TURN_FPS.map((v) => [v, String(v)]), c.fps, 'fps', { pcrenderFps: '' })),
    ...field(t('pcrender.turn.smooth'), select(TURN_PASSES.map((v) => [v, t('pcrender.turn.passes', { n: v })]), c.passes, 'passes', { pcrenderPasses: '' })),
    ...field(t('pcrender.turn.format'), select(TURN_FORMATS.map((v) => [v, t('pcrender.turn.format.' + v)]), c.format, 'format', { pcrenderFormat: '' })));
  if (c.format === 'gif') {
    turn.append(...field(t('pcrender.turn.gif.width'), select(GIF_WIDTHS.map((v) => [v, t('pcrender.turn.gif.width.n', { n: v })]), c.gifWidth, 'gifWidth', { pcrenderGifWidth: '' })),
      el('p', { className: 'pc-note span', dataset: { pcrenderGifNote: '' } }, t('pcrender.turn.gif.note', { px: c.gifWidth, fps: Math.min(GIF_MAX_FPS, c.fps) })));
  }
  box.append(look, DU.panel(host, K, { readOnly: host.mode === 'assembly' }), pic, lampsBlock(host, K, c), setsBlock(host, K, c), el('div', { className: 'pc-block' }, el('h3', { className: 'pc-h' }, t('pcrender.turn.title')), turn,
    el('div', { className: 'pc-actions' }, K.btn(t('pcrender.turn.go'), () => renderTurntable(host), 'pc-btn btn-line btn-xs-cc', { dataset: { pcrenderTurn: '' }, disabled: !!S.running || !list.length })),
    el('p', { className: 'pc-note' }, t('pcrender.turn.note')),
    ...(c.sky ? [el('p', { className: 'pc-note', dataset: { pcrenderTurnSky: '' } }, t('pcrender.sky.turn_note', { set: lightName(c.lighting) }))] : [])));
  DU.overlay(host);
  return t('pcrender.ws.label');
}
function lightingSelect(host, c) {
  const { el } = host;
  const value = c.set && savedSets().some((x) => x.name === c.set) ? 'set:' + c.set : c.sky ? 'sky:' + c.sky : c.lighting;
  const opt = (v, label) => el('option', { value: v, selected: v === value }, label);
  const group = (label, list) => el('optgroup', { label }, ...list);
  const sel = el('select', { className: 'pc-select', id: 'pc-render-lighting', dataset: { pcrenderLighting: '' } },
    group(t('pcrender.lighting.ready'), RF.LIGHTING.map((l) => opt(l.id, lightName(l.id)))),
    group(t('pcrender.lighting.skies'), [...RL.SKY_PICTURES.map((id) => opt('sky:' + id, t('pcrender.sky.' + id))), opt('sky:' + RL.OWN_SKY, t('pcrender.sky.own'))]),
    ...(savedSets().length ? [group(t('pcrender.lighting.saved'), savedSets().map((x) => opt('set:' + x.name, x.name)))] : []));
  sel.addEventListener('change', () => {
    const v = sel.value;
    if (v.startsWith('set:')) applySet(host, savedSets().find((x) => x.name === v.slice(4)));
    else if (v.startsWith('sky:')) change(host, { sky: v.slice(4), set: '' });
    else change(host, { lighting: v, sky: '', set: '' });
  });
  return sel;
}
/** A button that opens a file picker. */
function filePick(host, K, label, accept, onFile, data) {
  const input = host.el('input', { type: 'file', accept, className: 'visually-hidden', dataset: { [data + 'File']: '' }, 'aria-label': label });
  input.addEventListener('change', () => { const f = input.files?.[0]; input.value = ''; if (f) onFile(f); });
  return [K.btn(label, () => input.click(), 'pc-btn btn-line btn-xs-cc', { dataset: { [data]: '' } }), input];
}
function skyRows(host, K, c) {
  const { el } = host;
  if (!c.sky) return [];
  const note = (key, vars, data) => el('p', { className: 'pc-note span', dataset: { [data]: '' } }, t(key, vars));
  const out = [...K.field(t('pcrender.sky.turn'), K.num(c.skyTurn, (v) => choose(host, 'skyTurn', v), { min: -180, max: 180, data: { pcrenderSkyTurn: '' } }))];
  if (c.sky === RL.OWN_SKY) {
    out.push(el('div', { className: 'pc-actions span' }, ...filePick(host, K, t('pcrender.sky.pick'), '.hdr,.exr', (f) => loadSkyPicture(host, f), 'pcrenderSkyPick')),
      S.skyPicture ? note('pcrender.sky.using', { file: S.skyPicture.name }, 'pcrenderSkyFile')
        : note(c.skyFile ? 'pcrender.sky.again' : 'pcrender.sky.none', { file: c.skyFile, set: lightName(c.lighting) }, 'pcrenderSkyFile'));
  }
  out.push(...K.field(t('render.horizon'), el('span', { className: 'pc-note' }, S.horizonPicture && S.horizonPicture.name === c.horizonFile ? S.horizonPicture.name : c.horizonFile ? t('render.horizon.again', { file: c.horizonFile }) : t('render.horizon.none'))),
    ...K.field(t('render.horizon.turn'), K.num(c.horizonTurn, (v) => choose(host, 'horizonTurn', v), { min: 0, max: 360, data: { pcrenderHorizonTurn: '' } })),
    ...K.field(t('render.horizon.height'), K.num(c.horizonTop, (v) => choose(host, 'horizonTop', v), { min: 2, max: 45, data: { pcrenderHorizonTop: '' } })),
    el('div', { className: 'pc-actions span' }, ...filePick(host, K, t('render.horizon.pick'), '.png,.jpg,.jpeg,.webp', (f) => loadHorizonPicture(host, f), 'pcrenderHorizonPick'),
      ...(c.horizonFile || S.horizonPicture ? [K.btn(t('render.horizon.remove'), () => removeHorizonPicture(host), 'pc-btn btn-line btn-xs-cc', { dataset: { pcrenderHorizonClear: '' } })] : [])),
    note('render.horizon.note', {}, 'pcrenderHorizonNote'));
  out.push(c.engine === 'hq' ? note('pcrender.sky.hq_note', {}, 'pcrenderSkyNote') : note('pcrender.sky.fast_note', { set: lightName(c.lighting) }, 'pcrenderSkyNote'));
  return out;
}
function lampsBlock(host, K, c) {
  const { el } = host;
  const set = (i, patch) => choose(host, 'lamps', c.lamps.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const L = RL.LAMP_LIMITS;
  const box = el('div', { className: 'pc-block', dataset: { pcrenderLamps: '' } }, el('h3', { className: 'pc-h' }, t('pcrender.lamps')));
  c.lamps.forEach((lamp, i) => {
    const data = (k) => ({ ['pcrenderLamp' + k]: String(i) });
    const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-render-lamp-name-' + i, maxLength: 40, value: lamp.name || t('pcrender.lamp.name_n', { n: i + 1 }), dataset: data('Name') });
    name.addEventListener('change', () => set(i, { name: name.value }));
    const color = el('input', { type: 'color', className: 'pc-input', id: 'pc-render-lamp-color-' + i, value: lamp.color, dataset: data('Color') });
    color.addEventListener('change', () => set(i, { color: color.value }));
    const num = (label, key, limits, d) => K.field(label, K.num(lamp[key], (v) => set(i, { [key]: v }), { min: limits[0], max: limits[1], data: data(d) }));
    const sel = (label, key, options, d) => K.field(label, K.sel(options.map((v) => [v, t('pcrender.lamp.' + key + '.' + v)]), lamp[key], (v) => set(i, { [key]: v }), data(d)));
    box.append(el('div', { className: 'pc-props', dataset: { pcrenderLamp: String(i) } },
      ...K.field(t('pcrender.lamp.name'), name),
      K.check(t('pcrender.lamp.on'), lamp.on, (v) => set(i, { on: v }), { dataset: data('On') }),
      ...sel(t('pcrender.lamp.shape'), 'shape', ['rect', 'round'], 'Shape'),
      ...(lamp.shape === 'round' ? num(t('pcrender.lamp.diameter'), 'w', L.size, 'W')
        : [...num(t('pcrender.lamp.width'), 'w', L.size, 'W'), ...num(t('pcrender.lamp.height_size'), 'h', L.size, 'H')]),
      ...num(t('pcrender.lamp.lumens'), 'lumens', L.lumens, 'Lumens'),
      ...K.field(t('pcrender.color'), color),
      ...num(t('pcrender.lamp.dist'), 'dist', L.dist, 'Dist'),
      ...num(t('pcrender.lamp.el'), 'el', L.el, 'El'),
      ...num(t('pcrender.lamp.az'), 'az', L.az, 'Az'),
      ...sel(t('pcrender.lamp.from'), 'from', ['part', 'view'], 'From'),
      el('div', { className: 'pc-actions span' }, K.btn(t('pcrender.lamp.remove'), () => choose(host, 'lamps', c.lamps.filter((x, k) => k !== i)), 'pc-btn btn-line btn-xs-cc', { dataset: data('Remove') }))));
  });
  box.append(el('div', { className: 'pc-actions' }, K.btn(t('pcrender.lamp.add'), () => choose(host, 'lamps', [...c.lamps, RL.newLamp(t('pcrender.lamp.name_n', { n: c.lamps.length + 1 }))]), 'pc-btn btn-line btn-xs-cc', { dataset: { pcrenderLampAdd: '' }, disabled: c.lamps.length >= RL.MAX_LAMPS })),
    el('p', { className: 'pc-note' }, t('pcrender.lamps.note')));
  return box;
}
function setsBlock(host, K, c) {
  const { el } = host;
  const name = el('input', { type: 'text', className: 'pc-input', id: 'pc-render-set-name', maxLength: 60, value: S.setName || c.set, dataset: { pcrenderSetName: '' } });
  name.addEventListener('input', () => { S.setName = name.value; });
  return el('div', { className: 'pc-block' }, el('h3', { className: 'pc-h' }, t('pcrender.sets')),
    el('div', { className: 'pc-props' }, ...K.field(t('pcrender.sets.name'), name)),
    el('div', { className: 'pc-actions' },
      K.btn(t('pcrender.sets.save'), () => saveSet(host, name.value), 'pc-btn btn-line btn-xs-cc', { dataset: { pcrenderSetSave: '' } }),
      ...(c.set ? [K.btn(t('pcrender.sets.delete'), () => deleteSet(host), 'pc-btn btn-line btn-xs-cc', { dataset: { pcrenderSetDelete: '' } })] : []),
      K.btn(t('pcrender.sets.to_file'), () => saveSetsFile(host), 'pc-btn btn-line btn-xs-cc', { dataset: { pcrenderSetToFile: '' }, disabled: !savedSets().length }),
      ...filePick(host, K, t('pcrender.sets.from_file'), '.json,application/json', (f) => loadSetsFile(host, f), 'pcrenderSetFrom')),
    el('p', { className: 'pc-note' }, t('pcrender.sets.note')));
}
function sizeLabel(key, view) {
  const z = key === 'small' ? SMALL : sizeFor({ size: key }, view.w, view.h);
  return t('pcrender.size.' + key, { w: z.w, h: z.h });
}

// Labels, blurb and titles go in as language-file keys (they pass registerWorkspace's checks) and are then turned into
// getters on the stored definition, so t() runs when the toolbar or switcher is drawn, never at import.
function lazyLabels(ws) {
  const lazy = (o, f) => { const key = o[f]; Object.defineProperty(o, f, { get: () => t(key), enumerable: true, configurable: true }); };
  lazy(ws, 'label'); lazy(ws, 'blurb');
  for (const g of ws.groups) { lazy(g, 'label'); for (const it of g.items) { lazy(it, 'label'); lazy(it, 'title'); } }
  return ws;
}

export const WORKSPACE = lazyLabels(registerWorkspace({
  id: KEY,
  label: 'pcrender.ws.label',
  icon: 'image',
  blurb: 'pcrender.ws.blurb',
  assemblies: true,   // opens while an assembly is open (then host.assembly() gives it)
  _state: S,
  groups: [{ label: 'pcrender.tb.group', items: [
    { cmd: 'render-picture', icon: 'camera', label: 'pcrender.tb.picture', title: 'pcrender.tb.picture.title' },
    { cmd: 'render-turntable', icon: 'arrow-repeat', label: 'pcrender.tb.turntable', title: 'pcrender.tb.turntable.title' },
    { cmd: 'render-settings', icon: 'sliders', label: 'pcrender.tb.settings', title: 'pcrender.tb.settings.title' },
    { cmd: 'render-stop', icon: 'stop-fill', label: 'pcrender.tb.stop', title: 'pcrender.tb.stop.title' },
  ] }],
  enter(host) {
    S.host = host; S.focus = null;
    if (typeof document !== 'undefined' && !document.getElementById('pc-render-css')) { const st = host.el('style', { id: 'pc-render-css' }); st.textContent = CSS; document.head.append(st); }
  },
  exit() { stop(); closeCard(); DU.clear(); },
  command(cmd, host) {
    if (cmd === 'render-picture') { renderPicture(host); return true; }
    if (cmd === 'render-turntable') { renderTurntable(host); return true; }
    if (cmd === 'render-settings') { openSettings(host); return true; }
    if (cmd === 'render-stop') { stop(); return true; }
    return false;
  },
  renderPanel,
  onPick(hit, host) {
    if (DU.onPick(hit, host)) return;   // MW.333: a face click for Add decal / Put on face / Copy to face
    if (hit?.inst === undefined) return;
    S.focus = host.assembly()?.asm.instances.find((i) => i.id === hit.inst)?.part ?? null;
    host.renderPanel();
    document.querySelector('[data-pcrender-part="' + S.focus + '"]')?.scrollIntoView({ block: 'nearest' });
  },
  keydown(ev, host) {
    if (ev.key !== 'Escape') return false;
    if (S.running) { stop(); return true; }
    if (S.card) { closeCard(); host.focusStage(); return true; }
    return false;
  },
  toolState(cmd, host) {
    if (cmd === 'render-stop') return S.running ? { ok: true } : { ok: false, why: t('pcrender.not_running') };
    if (S.running) return { ok: false, why: t('pcrender.busy') };
    return subjects(host).length ? { ok: true } : { ok: false, why: t('pcrender.nothing') };
  },
  rebuilt(host) { host.renderPanel(); },
}));
export const _state = S;   // tests
