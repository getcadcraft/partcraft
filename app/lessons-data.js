/* SPDX-License-Identifier: Apache-2.0 */
/**
 * lessons-data.js — PartCraft's guided lessons (EG.23; MW.223): the steps and the questions each step asks. DOM-free, so Node tests them
 * (tools/partcraft-test/test-lessons-more.mjs). The engine and the panel are the shell's (assets/js/lessons.js, app-lessons.js).
 *
 *   partLessons(tr, pc) → { lessons, probes }     pc = { part(), regen(), pick?(), multi?() }; tr = the app's t()
 *
 * A probe reads the part (and, for the "click a face / an edge" steps, what is picked) and never throws: an empty or half-built part is false,
 * so a lesson started on a part that already has the feature ticks those steps. The print steps are events the page sends when the check ran,
 * its window closed and an STL or 3MF was saved: 'print.check', 'print.read', 'print.export'.
 */

// part.js's starting values (its DEFAULTS): a "set the size" step is done once the number is no longer the one the tool starts with
export const HOLE_D = 6, FILLET_R = 2;

export function partFacts(pc) {
  const feats = () => ((pc.part() && pc.part().features) || []).filter((f) => f && !f.suppressed);
  const solidOk = () => { const r = pc.regen(); return !!(r && r.stats && r.stats.volume > 0); };
  const picks = () => [pc.pick?.(), ...(pc.multi?.() || [])].filter(Boolean);
  const holes = () => feats().filter((f) => f.type === 'hole');
  const withEdges = (type) => feats().filter((f) => f.type === type && Array.isArray(f.edges) && f.edges.length > 0);
  const other = (a, b) => Math.abs(Number(a) - b) > 1e-9;
  return {
    'pc-sketch': () => feats().some((f) => f.type === 'sketch' && f.sketch && (f.sketch.entities || []).length > 0),
    'pc-solid': () => solidOk() && feats().some((f) => ['extrude', 'revolve', 'sweep', 'pipe', 'loft'].includes(f.type) && f.op !== 'cut'),
    'pc-hole': () => solidOk() && feats().some((f) => f.type === 'hole' || ((f.type === 'extrude' || f.type === 'revolve') && f.op === 'cut')),
    'pc-body': () => solidOk(),   // any solid, however it was made (a ready shape or an opened file counts)
    'pc-face': () => picks().some((p) => p.kind === 'face' && p.flat !== false) || holes().length > 0,
    'pc-holed': () => holes().length > 0,
    'pc-hole-through': () => holes().some((f) => f.through === true),
    'pc-hole-size': () => holes().some((f) => other(f.d, HOLE_D)),
    'pc-edge': () => picks().some((p) => p.kind === 'edge') || withEdges('fillet').length > 0 || withEdges('chamfer').length > 0,
    'pc-fillet': () => withEdges('fillet').length > 0,
    'pc-fillet-radius': () => withEdges('fillet').some((f) => other(f.r, FILLET_R)),
    'pc-chamfer': () => withEdges('chamfer').length > 0,
  };
}

export function partLessons(tr, pc) {
  const step = (lesson, id, done, hints = 1) => ({ id, text: tr(`pc.lesson.${lesson}.${id}`), hints: Array.from({ length: hints }, (_, i) => tr(`pc.lesson.${lesson}.${id}.h${i + 1}`)), done });
  const lesson = (id, key, steps) => ({ id: 'partcraft.' + id, title: tr(`pc.lesson.${key}.title`), intro: tr(`pc.lesson.${key}.intro`), level: 'beginner', steps, badge: { title: tr(`pc.lesson.${key}.badge`) } });
  const probe = (name) => ({ probe: name }), event = (name) => ({ event: name });
  const facts = partFacts(pc);
  return {
    lessons: [
      lesson('first-part', 'first', [step('first', 'sketch', probe('pc-sketch'), 2), step('first', 'solid', probe('pc-solid')), step('first', 'hole', probe('pc-hole'))]),
      lesson('add-a-hole', 'hole', [step('hole', 'face', probe('pc-face')), step('hole', 'hole', probe('pc-holed'), 2),
        step('hole', 'through', probe('pc-hole-through')), step('hole', 'size', probe('pc-hole-size'))]),
      lesson('round-edges', 'round', [step('round', 'solid', probe('pc-body')), step('round', 'edge', probe('pc-edge')), step('round', 'fillet', probe('pc-fillet')),
        step('round', 'radius', probe('pc-fillet-radius')), step('round', 'chamfer', probe('pc-chamfer'))]),
      lesson('ready-to-print', 'print', [step('print', 'solid', probe('pc-body')), step('print', 'check', event('print.check')), step('print', 'read', event('print.read')),
        step('print', 'export', event('print.export'))]),
    ],
    // the engine catches a throwing probe too; guarded here so each probe is safe to call by itself
    probes: Object.fromEntries(Object.entries(facts).map(([k, f]) => [k, () => { try { return !!f(); } catch { return false; } }])),
  };
}

/**
 * MW.223: where the hint points. A lesson step → the toolbar (or panel) buttons that do it, first one found wins; a step done by clicking in
 * the view has none. Key: "<lesson id>/<step id>". DOM-free data; shell-mount.js finds the button and pulses it for three seconds.
 */
const EXPORT = ['.pc-tools [data-cmd="export-print"]'];
export const LESSON_POINTS = Object.freeze({
  'partcraft.first-part/sketch': ['.pc-tools [data-cmd="sketch"]'],
  'partcraft.first-part/solid': ['.pc-tools [data-cmd="extrude"]'],
  'partcraft.first-part/hole': ['.pc-tools [data-cmd="hole"]'],
  'partcraft.add-a-hole/hole': ['[data-face-action="hole"]', '.pc-tools [data-cmd="hole"]'],
  'partcraft.round-edges/solid': ['.pc-tools [data-cmd="sketch"]', '.pc-tools [data-cmd="extrude"]'],
  'partcraft.round-edges/fillet': ['[data-face-action="fillet"]', '.pc-tools [data-cmd="fillet"]'],
  'partcraft.round-edges/chamfer': ['[data-face-action="chamfer"]', '.pc-tools [data-cmd="chamfer"]'],
  'partcraft.ready-to-print/solid': ['.pc-tools [data-cmd="sketch"]', '.pc-tools [data-cmd="extrude"]'],
  'partcraft.ready-to-print/check': EXPORT,
  'partcraft.ready-to-print/export': EXPORT,
});

/**
 * MW.780 "Show me": the rule for each step that is not simply "the button in LESSON_POINTS" (lessons-show.js reads both).
 *   { buttons: [selector] }          point at the first that is there (closed menus are opened)
 *   { view: 'face' | 'edge' }        a flat face / an edge of the part, found on screen
 *   { feature: type, label: key }    the input labelled t(key) of that feature; while it is not selected, its row in the feature list
 */
export const LESSON_SHOW = Object.freeze({
  'partcraft.add-a-hole/face': { view: 'face' },
  'partcraft.add-a-hole/through': { feature: 'hole', label: 'app.hole.through_all' },
  'partcraft.add-a-hole/size': { feature: 'hole', label: 'app.hole.diameter_mm' },
  'partcraft.round-edges/edge': { view: 'edge' },
  'partcraft.round-edges/radius': { feature: 'fillet', label: 'app.fillet.radius_mm' },
  'partcraft.ready-to-print/read': { buttons: EXPORT },
});
