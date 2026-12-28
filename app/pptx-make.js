/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pptx-make.js — the presentation of what is open (MW.1661): the facts the panels show and pictures of the view, put into slides
 * (pptx-plan.js) and written (pptx-write.js). Used by the window (pptx-ui.js) and the assistant tool (pptx-tools.js). Read only:
 * no undo step, and the person's view, section and selection are as they were afterwards.
 *
 *   app = { mode(), part(), regen(), asm(), asmBuilds(), view(), fileBase(), built(), asmBuilt() }
 *   presentationOf(app, choices) → { bytes, file, slides: [{ kind, title }] }
 */
import { screenshot } from './shot-tools.js';
import { weighPart } from './body-material.js';
import { allVars, evaluateVars, isText } from './params.js';
import * as BOM from './bom.js';
import { planDeck, titlePicture, DECK_VIEWS } from './pptx-plan.js';
import { pptx, layoutSlides } from './pptx-write.js';
import { tw } from './pptx-words.js';

export const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

const sizeOfBox = (b) => [0, 1, 2].map((i) => b.max[i] - b.min[i]);

function partFacts(app) {
  const part = app.part(), regen = app.regen(), s = regen.stats;
  const w = weighPart(part, regen);
  const names = w.own ? [...new Set(w.bodies.map((b) => b.material?.name).filter(Boolean))].join(' + ') : part.material?.name || '';
  let parameters = [];
  if (part.params && allVars(part.params).length) {
    const { values } = evaluateVars(part.params);
    parameters = allVars(part.params).map((v) => (isText(v) ? { name: v.name, value: v.text ?? '', formula: '' } : { name: v.name, value: values.get(v.name), formula: v.expr }));
  }
  return { kind: 'part', name: part.name || app.fileBase(), size: sizeOfBox(s.bbox), volume: s.volume, area: s.area, mass: w.grams, material: names, bodies: s.bodies, parameters };
}

function assemblyFacts(app, view) {
  const asm = app.asm(), rows = BOM.bomRows(asm, app.asmBuilds(), { extra: true });
  const real = rows.filter((r) => !r.own), weighed = real.filter((r) => Number.isFinite(r.massTotal));
  const box = view.box;
  return {
    kind: 'assembly', name: asm.name || 'assembly', size: box && Number.isFinite(box.max.x) && box.max.x >= box.min.x ? [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z] : null,
    mass: weighed.length ? weighed.reduce((a, r) => a + r.massTotal, 0) : null, massPartial: weighed.length < real.length,
    partsCount: real.length, copies: real.reduce((a, r) => a + r.qty, 0),
    parts: rows.map((r) => ({ item: r.item, number: r.number, name: r.name, qty: r.qty, material: r.material, mass: r.massTotal })),
  };
}

const pngOf = async (canvas) => {
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('A picture could not be made.');
  const pic = { data: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
  canvas.width = 0; canvas.height = 0;   // the memory back at once
  return pic;
};

/** Selection marks, drag handles, reference planes and axes are not the model: hidden for the pictures → a function that puts them back. */
function hideAids(view) {
  const keep = new Set([view.root, view.camera, view.floor]);
  const list = [...(view.scene?.children || []).filter((o) => !keep.has(o) && !o.isLight), view.hl, view.hover, view.peek, ...(view.marks || [])].filter((o) => o && o.visible);
  for (const o of list) o.visible = false;
  return () => { for (const o of list) o.visible = true; view.renderNow(); };
}

/** The pictures, all drawn before the screen repaints. A side view shows the whole model: the person's own section is put aside for it. */
function shoot(app, view, choices) {
  const want = DECK_VIEWS.filter((v) => choices.views.includes(v));
  if (!want.includes('iso')) want.push('iso');   // the title slide's picture
  const maxSize = choices.size || 1200, canvases = {};
  const cut = view.section ? { ...view.section } : null;
  const solids = () => (view.instMode && view.batches?.length ? view.batches.flatMap((b) => [b.mesh]) : view.mesh ? [view.mesh] : []);
  const orders = cut ? solids().map((m) => [m, m.renderOrder]) : [];
  let back = null;
  try {
    if (want.includes('current')) canvases.current = screenshot(app, view, { maxSize }).canvas;   // as the person sees it
    back = hideAids(view);
    if (choices.section) canvases.section = screenshot(app, view, { view: 'iso', section: { plane: choices.section }, maxSize }).canvas;
    if (cut) view.setSection(null);
    for (const v of want) if (v !== 'current') canvases[v] = screenshot(app, view, { view: v, maxSize }).canvas;
  } finally {
    back?.();
    if (cut) { view.setSection(cut); for (const [m, order] of orders) m.renderOrder = order; view.renderNow(); }
  }
  // the title slide takes the angled view; when the person did not tick it, it is on no slide of its own
  return canvases;
}

export async function presentationOf(app, choices) {
  const mode = app.mode();
  if (mode === 'drawing') throw new Error(tw('pptx.not_in_drawing'));
  if (mode !== 'model' && mode !== 'assembly') throw new Error(tw('pptx.not_now'));
  await (mode === 'assembly' ? app.asmBuilt() : app.built());
  const view = app.view();
  if (!view || typeof document === 'undefined') throw new Error(tw('pptx.nothing'));
  if (mode === 'assembly' ? !app.asm().instances.length : !app.regen()?.mesh?.indices?.length) throw new Error(tw('pptx.nothing'));
  const facts = mode === 'assembly' ? assemblyFacts(app, view) : partFacts(app);
  const canvases = shoot(app, view, choices);
  const pictures = {};
  for (const [k, c] of Object.entries(canvases)) pictures[k] = await pngOf(c);
  facts.pictures = pictures;
  const today = new Date();
  const slides = planDeck(facts, { ...choices, title: choices.title || facts.name, subtitle: choices.subtitle ?? today.toLocaleDateString(document.documentElement.lang || undefined, { year: 'numeric', month: 'long', day: 'numeric' }) });
  slides[0].picture = titlePicture(pictures);
  const size = choices.shape === '4:3' ? '4:3' : '16:9', continued = tw('pptx.continued');
  const bytes = pptx({ title: slides[0].title, slides, size, continued, date: today });
  const file = (mode === 'assembly' ? (app.asm().name || 'assembly').replace(/[^A-Za-z0-9 _.-]+/g, '_').trim().slice(0, 80) || 'assembly' : app.fileBase()) + '.pptx';
  return { bytes, file, slides: layoutSlides({ slides, size, continued }).map((s) => ({ kind: s.kind, title: s.title })) };
}
