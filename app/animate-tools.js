/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program or the person's script, not shown as the app's own words (AGENTS-SPEC §5). */
/**
 * animate-tools.js — exploded views and motion studies as animations and videos from a script or an assistant (DOM-free): list the
 * exploded views of the open assembly, record one into the animation of the manual (Illustrate), read, clear and play it, and save
 * the animation or a motion study as a video. The window side runs the code the buttons run (ws-illustrate.js scriptDesk,
 * motion-ui.js); the Python add-on has the tools as cadcraft.animation_record_explode() and so on.
 *
 *   ANIM_TOOL_DEFS: [{ name, group, title, description, inputSchema, untrusted, exec(ctx, args) }]
 *   ctx = { asm(): Promise<assembly> (throws when no assembly is open),
 *           desk: { peek() → manual | null, record(view, {start, step}) → {m, base, keys}, clear() → boolean, play({from, loop}) → {m, base},
 *                   video({kind, width}) → {blob, ext, mime, name, frames, fps, width, height} },
 *           motionVideo(settings, video) → the same without name (+ duration),
 *           save(bytes, name, mime, args) → { path } | { downloaded }, canPath: boolean, fileBase() }
 */
import * as TL from './illustrate/timeline.js';
import { cardSettings, SETTINGS, SETTING_NEEDS } from './motion-tools.js';
import { VIDEO } from './motion-video.js';

const bad = (m) => { throw new Error(m); };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const r6 = (v) => (Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : v);
export const ANIM_KINDS = ['webm', 'mp4', 'png'];
export const EXT = { webm: 'webm', mp4: 'mp4', gif: 'gif', png: 'zip' };

/** The exploded views of an assembly as a script reads them. */
export function listExplodes(asm) {
  const name = (id) => asm.instances.find((i) => i.id === id)?.name || id;
  return (asm.views || []).map((v) => ({ id: v.id, name: v.name, steps: v.steps.map((s) => ({ parts: s.insts.map(name), distance: r6(s.dist), direction: s.dir.map(r6) })) }));
}

/** The view a script means: by id, then by name; with no name, the only one. */
export function pickExplode(asm, ref) {
  const views = asm.views || [];
  if (!views.length) bad('The assembly has no exploded view: make one first (Assembly › Exploded view).');
  const names = views.map((v) => '"' + v.name + '"').join(', ');
  let hits = ref === undefined || ref === null || ref === '' ? views : views.filter((v) => v.id === ref);
  if (!hits.length) hits = views.filter((v) => v.name === ref);
  if (!hits.length) bad('There is no exploded view "' + ref + '". The assembly has: ' + names + '.');
  if (hits.length > 1) bad('Say which exploded view (by name or id): the assembly has ' + names + '.');
  if (!hits[0].steps.length) bad('The exploded view "' + hits[0].name + '" has no steps.');
  return hits[0];
}

/** The manual's animation in short: its length, and for each keyed part its key times and how far it ends from where it starts. */
export function animationSummary(m, base = m.scene) {
  const a = m.anim;
  if (!a) return null;
  const from = TL.frameAt(m, 0, base).world, to = TL.frameAt(m, a.length, base).world;
  const parts = [];
  for (const inst of m.instances) {
    const n = m.animIds?.of[inst.id];
    if (n === undefined) continue;
    const times = new Set();
    for (const o of a.objects) if (o.path[0] === n) for (const k of o.keys) times.add(k.t);
    for (const p of a.props || []) if (p.target === 'obj:' + n) for (const k of p.keys) times.add(k.t);
    if (!times.size) continue;
    const p = from.get(inst.id), q = to.get(inst.id);
    parts.push({ name: inst.name, keys: [...times].sort((x, y) => x - y).map(r6), moves_mm: p && q ? r6(Math.hypot(q[12] - p[12], q[13] - p[13], q[14] - p[14])) : 0 });
  }
  return { length: r6(a.length), fps: a.fps, camera: a.camera.map((k) => r6(k.t)), parts };
}

/** A path, when given, must end in the file's own kind: checked before the frames are drawn. */
export function checkPath(a, ext, canPath) {
  if (!a.path) return;
  if (!canPath) bad('File paths work only in CadCraft Studio (the desktop app): leave path out and the file downloads.');
  if (!new RegExp('\\.' + ext + '$', 'i').test(a.path)) bad('This video is a .' + ext + ' file: give a path ending in .' + ext + '.');
}

async function saved(ctx, a, out, name, seconds) {
  const bytes = new Uint8Array(await out.blob.arrayBuffer());
  const where = await ctx.save(bytes, name, out.mime, a);
  return { ...where, file: name, frames: out.frames, fps: r6(out.fps), seconds: r6(seconds), width: out.width, height: out.height, bytes: bytes.length };
}

const PATH = { type: 'string', minLength: 1, maxLength: 1024, description: 'Studio: where to write, inside the allowed folders. Left out: the file downloads.' };
const OVERWRITE = { type: 'boolean', default: false, description: 'true replaces an existing file at the path (default false: an existing file is never overwritten).' };

export const ANIM_TOOL_DEFS = [
  { name: 'assembly_explodes', group: 'read', title: 'List the exploded views', untrusted: true,
    description: 'The exploded views of the open assembly: id, name and the steps in the order they play, each with its parts, distance in mm and direction. Changes nothing.',
    inputSchema: obj({}),
    async exec(ctx) { return { views: listExplodes(await ctx.asm()) }; } },
  { name: 'animation_record_explode', group: 'edit', title: 'Record an exploded view into the animation', untrusted: true,
    description: 'Record an exploded view of the open assembly into the animation of its manual, as Illustrate › Animation › Record the exploded view does: the parts start assembled and each step ends step seconds later, after the keys already there. Opens the Illustrate workspace and makes the manual from the open assembly when none is open. All the changes of one script run are one undo step. The animation is kept when the manual is saved.',
    inputSchema: obj({ view: { type: 'string', maxLength: 200, description: 'The exploded view: its id or exact name (assembly_explodes lists them). Left out: the only one.' },
      start: { type: 'number', minimum: 0, maximum: 3600, description: 'Time of the assembled state in seconds (default: the end of the animation so far).' },
      step: { type: 'number', minimum: 0.1, maximum: 600, description: 'Seconds per step (default 1).' } }),
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const v = pickExplode(asm, a.view);
      const r = await ctx.desk.record(v, { start: a.start, step: a.step ?? 1 });
      return { manual: r.m.name, view: v.name, keyed: r.keys, animation: animationSummary(r.m, r.base) };
    } },
  { name: 'animation_get', group: 'read', title: 'Read the animation', untrusted: true,
    description: 'The animation of the open manual: its length in seconds, frames per second, camera key times, and for each keyed part its key times and how far it ends from where it starts (moves_mm). animation is null when there is none. Changes nothing.',
    inputSchema: obj({}),
    async exec(ctx) {
      const d = ctx.desk.peek();
      return d ? { manual: d.m.name, animation: animationSummary(d.m, d.base) } : { manual: null, animation: null };
    } },
  { name: 'animation_clear', group: 'edit', title: 'Clear the animation', untrusted: true,
    description: 'Remove every key of the open manual\'s animation (Illustrate › Animation › Clear the animation). One undo step.',
    inputSchema: obj({}),
    async exec(ctx) { return { cleared: await ctx.desk.clear() }; } },
  { name: 'animation_play', group: 'read', title: 'Play the animation', untrusted: true,
    description: 'Show the Illustrate workspace and play the manual\'s animation, as the Play button does. Returns at once; the parts keep moving in the view. Changes nothing in the file.',
    inputSchema: obj({ from: { type: 'number', minimum: 0, maximum: 3600, description: 'Start time in seconds (default 0).' }, loop: { type: 'boolean', description: 'Repeat (default false).' } }),
    async exec(ctx, a) {
      const r = await ctx.desk.play({ from: a.from ?? 0, loop: a.loop === true });
      return { playing: true, animation: animationSummary(r.m, r.base) };
    } },
  { name: 'animation_video', group: 'export', title: 'Save the animation as a video', untrusted: true,
    description: 'Draw the manual\'s animation frame by frame and save it as a video, as Illustrate › Animation › Save video does: webm, mp4 (where this browser can encode it) or png (the frames as numbered pictures in a ZIP). At most 10000 frames. With a path (Studio) it is written there, else it downloads.',
    inputSchema: obj({ kind: { type: 'string', enum: ANIM_KINDS, default: 'webm', description: 'webm (default), mp4 or png (a ZIP of frames).' },
      width: { type: 'integer', minimum: 320, maximum: 3840, description: 'Width in pixels (default 1280); the height follows the view\'s shape.' }, path: PATH, overwrite: OVERWRITE }),
    async exec(ctx, a) {
      const kind = a.kind || 'webm';
      checkPath(a, EXT[kind], ctx.canPath);
      const out = await ctx.desk.video({ kind, width: a.width || 1280 });
      return { kind, ...(await saved(ctx, a, out, out.name, out.frames / out.fps)) };
    } },
  { name: 'assembly_motion_video', group: 'export', title: 'Save a motion study as a video', untrusted: true,
    description: 'Run a motion study of the open assembly (the settings of assembly_motion_study), show it on the Motion card and save it as a video, as the card\'s Save video does: webm, mp4 (where this browser can encode it), gif or png (the frames in a ZIP). At most 4000 frames. With a path (Studio) it is written there, else it downloads. The assembly is not changed.',
    inputSchema: obj({ ...SETTINGS, format: { type: 'string', enum: [...VIDEO.formats], default: 'webm', description: 'webm (default), mp4, gif or png (a ZIP of frames).' },
      width: { type: 'integer', enum: [0, ...VIDEO.widths.filter((w) => w !== 'view')], description: 'Width in pixels (default 1280; 0 = the view\'s own width).' },
      fps: { type: 'integer', enum: [...VIDEO.fps], description: 'Frames per second (default 0: one frame per step, over the study\'s own time).' },
      text: { type: 'boolean', description: 'Write the time and the driven value in the corner (default false).' }, path: PATH, overwrite: OVERWRITE }, SETTING_NEEDS),
    async exec(ctx, a) {
      const asm = await ctx.asm();
      const format = a.format || 'webm';
      checkPath(a, EXT[format], ctx.canPath);
      const video = { format, width: a.width === 0 ? 'view' : a.width || 1280, fps: a.fps || 0, text: a.text === true };
      const out = await ctx.motionVideo(cardSettings(asm, a), video);
      return { kind: format, ...(await saved(ctx, a, out, ctx.fileBase() + '-motion.' + out.ext, out.duration)) };
    } },
];
