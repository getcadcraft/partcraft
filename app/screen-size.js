/* SPDX-License-Identifier: Apache-2.0 */
/**
 * screen-size.js — how many CSS pixels of this screen make one millimeter, for Actual size (MW.1220). No DOM: the card and
 * the command are screen-size-ui.js. The store is one plain object, kept on this computer only:
 *   { screens: [ { w, h, dpr, pxPerMm } | { w, h, dpr, skipped: true } ] }
 * w × h is screen.width × screen.height and dpr the devicePixelRatio when it was set. pxPerMm is CSS pixels per mm at that dpr.
 */
export const STORE_KEY = 'partcraft.screenSize';
export const CARD_MM = 85.6;                 // the width of an ID-1 size card
export const DEFAULT_PX_PER_MM = 96 / 25.4;  // not set: 96 CSS pixels per inch
export const MIN_PX_PER_MM = 1, MAX_PX_PER_MM = 40;
const MAX_SCREENS = 8;

const pos = (v) => Number.isFinite(v) && v > 0;
const okValue = (v) => Number.isFinite(v) && v >= MIN_PX_PER_MM && v <= MAX_PX_PER_MM;
const okScreen = (s) => !!s && pos(s.width) && pos(s.height) && pos(s.dpr);

/** The name of a screen: its two sides, so turning a tablet round does not make it another screen. */
export function keyOf({ width, height }) {
  return `${Math.round(Math.max(width, height))}x${Math.round(Math.min(width, height))}`;
}

/** A card held against the bar: the bar's width in CSS px is 85.60 mm. null when outside the limits. */
export function fromCard(widthPx) {
  const v = widthPx / CARD_MM;
  return okValue(v) ? v : null;
}
/** A marked length of lengthPx CSS px that measures typedMm on a ruler. null when outside the limits. */
export function fromRuler(lengthPx, typedMm) {
  const v = pos(typedMm) ? lengthPx / typedMm : NaN;
  return okValue(v) ? v : null;
}

/** What was read from storage, with anything that is not a good entry left out. */
export function clean(store) {
  const list = Array.isArray(store?.screens) ? store.screens : [];
  const screens = [];
  for (const e of list) {
    if (!e || !pos(e.w) || !pos(e.h) || !pos(e.dpr)) continue;
    if (okValue(e.pxPerMm)) screens.push({ w: e.w, h: e.h, dpr: e.dpr, pxPerMm: e.pxPerMm });
    else if (e.skipped === true) screens.push({ w: e.w, h: e.h, dpr: e.dpr, skipped: true });
  }
  return { screens: screens.slice(-MAX_SCREENS) };
}

/**
 * The entry that belongs to this screen: the same size in CSS pixels (browser zoom leaves it as it is in most browsers),
 * else the same size in device pixels (browsers that shrink the screen size when zoomed, and a changed OS scale).
 */
export function entryFor(store, screen) {
  if (!okScreen(screen)) return null;
  const list = clean(store).screens, key = keyOf(screen);
  const same = list.filter((e) => keyOf({ width: e.w, height: e.h }) === key);
  if (same.length) return same.find((e) => e.dpr === screen.dpr) || same[same.length - 1];
  const long = Math.max(screen.width, screen.height) * screen.dpr, short = Math.min(screen.width, screen.height) * screen.dpr;
  const near = (a, b) => Math.abs(a - b) <= 4;
  return list.slice().reverse().find((e) => near(Math.max(e.w, e.h) * e.dpr, long) && near(Math.min(e.w, e.h) * e.dpr, short)) || null;
}

/**
 * CSS pixels per mm on this screen now: { value, set }. A CSS pixel covers dprNow device pixels, so after browser zoom (or a
 * changed OS scale) the kept value is scaled by dprAtSetting / dprNow and stays the same length on the glass.
 */
export function pxPerMm(store, screen, dprNow = screen?.dpr) {
  const e = entryFor(store, screen);
  if (!e || !e.pxPerMm || !pos(dprNow)) return { value: DEFAULT_PX_PER_MM, set: false };
  return { value: e.pxPerMm * (e.dpr / dprNow), set: true };
}

function without(store, screen) {
  const gone = entryFor(store, screen), key = keyOf(screen);
  return clean(store).screens.filter((e) => keyOf({ width: e.w, height: e.h }) !== key && !(gone && e.w === gone.w && e.h === gone.h));
}
/** A new store with this screen set to value (CSS px per mm at screen.dpr). A value outside the limits changes nothing. */
export function put(store, screen, value) {
  if (!okScreen(screen) || !okValue(value)) return clean(store);
  return clean({ screens: [...without(store, screen), { w: screen.width, h: screen.height, dpr: screen.dpr, pxPerMm: value }] });
}
/** A new store that remembers "Not now" for this screen (a kept value is left alone). */
export function skip(store, screen) {
  if (!okScreen(screen) || entryFor(store, screen)?.pxPerMm) return clean(store);
  return clean({ screens: [...without(store, screen), { w: screen.width, h: screen.height, dpr: screen.dpr, skipped: true }] });
}
/** A new store with this screen back to "not set". */
export function forget(store, screen) {
  return okScreen(screen) ? { screens: without(store, screen) } : clean(store);
}
