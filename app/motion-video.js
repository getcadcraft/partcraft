/* SPDX-License-Identifier: Apache-2.0 */
/**
 * motion-video.js — Save video for a motion study (0.14 MW.342). DOM-free: the plan of the frames and the dialog's settings; the card
 * (motion-ui.js) draws each frame and hands it to the video writers (render/video.js, gif-write.js).
 *
 *   VIDEO = { formats, widths, fps }              what the dialog offers (fps 0 = the run's own time)
 *   videoSettings(raw) → { format, width, fps, text }     a clean copy (an unknown value falls back to the default)
 *   framePlan(study, fps) → { fps, duration, frames: [{ i, time, value, k }] }
 *       fps 0: one frame per stored step, played over the run's own duration (the frame rate is steps ÷ time);
 *       fps > 0: frames at 1/fps s from the first step to the last, the value between two steps interpolated.
 *       A run that stopped at contact has its rows cut at the stop, so the plan ends there.
 *   overlayText(frame, study, names) → one line: the time and the driven value
 */
export const VIDEO = Object.freeze({ formats: ['webm', 'mp4', 'gif', 'png'], widths: ['view', 1280, 1920], fps: [0, 12, 24, 30] });
export const VIDEO_DEFAULTS = Object.freeze({ format: 'webm', width: 1280, fps: 0, text: false });
export const MAX_FRAMES = 4000;

export function videoSettings(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    format: VIDEO.formats.includes(r.format) ? r.format : VIDEO_DEFAULTS.format,
    width: VIDEO.widths.includes(r.width) ? r.width : VIDEO_DEFAULTS.width,
    fps: VIDEO.fps.includes(r.fps) ? r.fps : VIDEO_DEFAULTS.fps,
    text: r.text === true,
  };
}

export function framePlan(study, fps = 0) {
  const rows = study?.rows || [];
  if (!rows.length) return { fps: 0, duration: 0, frames: [] };
  const last = rows[rows.length - 1].time;
  if (!(fps > 0) || rows.length === 1) {
    const dur = last > 0 ? last : Number(study.spec?.duration) || 1;
    const own = rows.length > 1 ? (rows.length - 1) / dur : 1;   // frames 0…n-1 span the run: n-1 intervals in `dur` seconds
    return { fps: Math.max(0.1, own), duration: dur, frames: rows.map((r, i) => ({ i, time: r.time, value: r.value, k: r.k ?? i })) };
  }
  const n = Math.min(MAX_FRAMES, Math.max(2, Math.round(last * fps) + 1));
  const frames = [];
  let k = 0;
  for (let i = 0; i < n; i++) {
    const time = n === 1 ? 0 : Math.min(last, i / fps);
    while (k < rows.length - 2 && rows[k + 1].time < time) k++;
    const a = rows[k], b = rows[Math.min(k + 1, rows.length - 1)];
    const s = b.time > a.time ? Math.min(1, Math.max(0, (time - a.time) / (b.time - a.time))) : 0;
    frames.push({ i, time, value: a.value + (b.value - a.value) * s, k: s < 0.5 ? k : Math.min(k + 1, rows.length - 1) });
  }
  return { fps, duration: last, frames };
}

const f3 = (v) => String(Number((Math.abs(v) < 1e-12 ? 0 : v).toFixed(3)));
/** "t = 1.000 s   Angle 45°" — the words come in through `say(key, values)` (the language system). */
export function overlayText(frame, study, say) {
  return say('motion.video.text', { time: f3(frame.time), value: f3(frame.value), unit: study.unit === 'deg' ? '°' : ' mm', key: String(say('asm.joint.value.' + String(study.key).toLowerCase())).replace(/\s*\([^)]*\)\s*$/, '') });
}
