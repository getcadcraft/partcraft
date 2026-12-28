/* SPDX-License-Identifier: Apache-2.0 */
/**
 * again.js — apply a tool and start it again, 0.16 MW.1263. PartCraft applies every change at once; OK at the foot of
 * these Properties only closes them. Shift+click OK, Shift+Enter with a feature's Properties open (also from a number box, which is set first) or Shift+click on Done while picking
 * its edges or faces keeps the feature and opens the same tool with the same numbers and nothing picked. Escape ends it.
 *
 * settingsOf(f) is DOM-free: what of a feature is a setting (kept) and what is a pick (not).
 */

/* 0.16 MW.1496: every step a person starts from a tool. Per type: `picks` are fields never carried to the next step (on top
 * of COMMON), `modes` the values of `mode` that need no pick (any other mode starts as the tool's own), `blank` what the
 * restarted step starts with where the tool would otherwise choose by itself, `sketch` that the restart waits for a free sketch. */
const world = {};   // nothing of its own: the common rules are enough
const EDGE = { picks: ['edge', 'sketch'] };
const SHEET = { picks: ['sheet', 'tool', 'at'] };
const BODIES = { picks: ['bodies'] };
const PLACED = { picks: ['plane', 'at', 'wallAt', 'wallDir'] };
const noSeeds = () => ({ seeds: [] });
export const AGAIN_TOOLS = {
  extrude: { picks: ['taperEdge'] }, revolve: { picks: ['axis'] }, hole: world,
  lpattern: { picks: ['bodies', 'skip', 'moved', 'bounds', 'values'], blank: noSeeds },
  cpattern: { picks: ['bodies', 'skip', 'moved', 'bounds', 'values'], blank: noSeeds },
  pointpattern: { picks: ['bodies', 'skip', 'moved', 'values'], blank: () => ({ seeds: [], sketch: null }) },
  mirror: { picks: ['bodies'], blank: (f) => ({ seeds: f.seeds === 'body' ? 'body' : [] }) },
  pathpattern: { picks: ['bodies', 'path', 'skip', 'moved'], blank: () => ({ seeds: [], bodies: [], path: [] }) },
  fillet: world, chamfer: world, shell: world,
  draft: { picks: ['pull'] }, thread: world, defeature: world, cornerrelief: { picks: ['from'] }, knurl: world, edgeprofile: world, dome: world,
  scaleface: world, moveface: world, splitface: world, offsetface: world, mergefaces: world, resizehole: { picks: ['moveU', 'moveV'] }, reblend: world,
  plane: { picks: ['planes', 'axis', 'points', 'face', 'edge'], modes: ['offset'] },
  axis: { picks: ['planes', 'points', 'face', 'edge'], modes: [] },
  point: { picks: ['points', 'edge'], modes: ['xyz'] },
  helix: { picks: ['start'] }, coil: { picks: ['helix', 'start'] },
  sweep: { picks: ['path', 'helix', 'binormal', 'guide'], sketch: true }, pipe: { picks: ['path'], sketch: true },
  loft: { picks: ['sections', 'guides', 'center'], sketch: true }, rib: world,
  braille: PLACED, qrcode: PLACED, shape: PLACED, gear: PLACED, hardware: PLACED,
  boxlid: { picks: ['plane', 'at'] }, lipgroove: world, tabslot: world, kerfbend: { picks: ['edge', 'start'] }, deform: { picks: ['curve'] },
  outlines: { picks: ['sketches'], sketch: true }, cutter: { picks: ['bridges'], sketch: true }, cellgrid: { picks: ['at'] },
  emboss: { picks: ['spot'], sketch: true },
  patch: SHEET, surfloft: { picks: ['sketches'] }, stitch: { picks: ['sheets'] }, thicken: SHEET, offsetsurf: SHEET, extendsurf: SHEET, trimsurf: SHEET,
  gordon: { picks: ['profiles', 'guides'] },
  combine: { picks: ['target', 'targets', 'tools'] }, movebody: { picks: ['bodies', 'from', 'to', 'edge', 'face', 'planes', 'point'], modes: ['translate', 'rotate'] },
  scalebody: { picks: ['bodies', 'point'] }, split: { picks: ['body', 'tool'] }, separate: BODIES, removebody: BODIES, offsetbody: BODIES,
  envelope: { picks: ['bodies', 'sides'] }, cells: { picks: ['body', 'planes'] }, web: { picks: [], sketch: true }, panels: { picks: ['body', 'steps'] },
  weld: { picks: ['bodies', 'off'] }, slidepocket: { picks: ['target', 'tools'] }, boundaryfill: { picks: ['bodies', 'planes', 'surfaces', 'keep'] },
  member: { picks: ['segs', 'caps', 'gussets'] },
  sheetbase: world, sheetloft: { picks: ['a', 'b', 'seam'] }, sheetflange: { picks: ['edge', 'upTo', 'segments'] }, sheetcontour: EDGE,
  sheetroll: { picks: ['edge', 'sketch', 'axis'] }, sheetmiter: world, sheethem: EDGE, sheetjog: world, sheetbend: world,
  sheetcorner: { picks: ['flanges'] }, sheetseam: world, sheetjoin: world, sheetrip: EDGE, sheetform: { picks: ['face'] },
  sheetgusset: { picks: ['bend'] }, sheetconvert: { picks: ['face', 'rip'] }, sheetflatcut: { picks: ['sketch', 'piece'] }, sheetprojcut: { picks: ['sketch'] },
};

/** Step types in FEATURE_LABELS that are not started again, each with why (the test checks that no type is in neither list). */
export const AGAIN_LEFT_OUT = {
  sketch: 'drawn in the sketch workspace; its drawing tools stay on', sketch3d: 'drawn in the 3D sketch; its drawing tools stay on',   // i18n-ignore: notes for the test, never shown
  import: 'a file that was opened', addonfeature: "started by the add-on's own command", generated: 'its settings are its script',   // i18n-ignore: notes for the test, never shown
  form: 'made by the Form workspace’s own Finish (restarted there)', heal: 'made by the repair form under one body in Check geometry',   // i18n-ignore: notes for the test, never shown
  plainthread: 'made together with its thread note from a thread table row',   // i18n-ignore: notes for the test, never shown
};

/** The tools that can be started again this way. */
export const AGAIN_TYPES = new Set(Object.keys(AGAIN_TOOLS));
/** The first seven (MW.1263) keep a restarted step that came out complete when Escape is pressed. */
const FIRST = new Set(['extrude', 'revolve', 'hole', 'fillet', 'chamfer', 'shell', 'draft']);

/** Picks, names and places: never carried to the next one. */
const COMMON = ['id', 'name', 'type', 'sketch', 'edges', 'faces', 'walls', 'regions', 'corners', 'full', 'edgeRule', 'seeds', 'run', 'upto', 'vertex', 'upto2', 'vertex2', 'startFace', 'suppressed', 'buildWhen', 'picture', 'linked', 'linkGone'];
const ENDS = ['upto', 'vertex', 'offset'];
/** A reference made by a pick (a face, an edge, a sketch line, another step); base planes and the part's own axes are choices. */
const PICKED_REF = ['face', 'edge', 'ref', 'sketch', 'axis', 'point', 'points', 'vertex', 'line', 'feature', 'entity', 'fixed'];

/** The numbers and choices of feature f, for the next feature of its type. */
export function settingsOf(f) {
  const out = JSON.parse(JSON.stringify(f)), rule = AGAIN_TOOLS[f.type] || world;
  for (const k of [...COMMON, ...(rule.picks || [])]) delete out[k];
  if (rule.modes && !rule.modes.includes(out.mode)) delete out.mode;
  if (ENDS.includes(out.end)) out.end = 'blind';   // an end that needs a pick starts as Blind
  if (Array.isArray(f.full)) out.full = [];
  if (Array.isArray(f.corners)) out.corners = [];
  if (out.dir && out.dir.kind === 'normal') delete out.dir.face;
  for (const [k, v] of Object.entries(out)) if (v && typeof v === 'object' && !Array.isArray(v) && PICKED_REF.includes(v.kind)) delete out[k];
  return out;
}

/** What the next step of f's type is started with: its settings, and empty where the tool would choose by itself. */
export function restartProps(f) {
  return { ...settingsOf(f), ...(AGAIN_TOOLS[f.type]?.blank?.(f) || {}) };
}

const emptyPick = (f) => !(f.edges?.length || f.faces?.length || f.full?.length || f.corners?.length);

/** A sketch with something to use that no step uses yet. */
function freeSketch(part, P, ST) {
  const used = new Set();
  const note = (v) => { if (typeof v === 'string') used.add(v); else if (v && typeof v.sketch === 'string') used.add(v.sketch); };
  for (const f of part.features) {
    for (const k of ['sketch', 'a', 'b']) note(f[k]);
    for (const k of ['path', 'sections', 'sketches', 'profiles', 'guides', 'segs']) if (Array.isArray(f[k])) f[k].forEach(note);
  }
  return part.features.slice(0, P.builtCount(part)).some((f) => (f.type === 'sketch' || f.type === 'sketch3d') && !used.has(f.id) && ST.regen?.results.get(f.id)?.status === 'ok');
}

export function mountAgain({ ST, ui, status, t, P, design, endPick, built, newFeature, commit, renderAll, undoIfTop, undoTop, drafting, slotOpen, cancelPicks, said }) {
  let restarted = null;   // { id, was, top }: the step a restart opened, dropped when Escape leaves it untouched
  const usable = () => ST.ws === design && !ST.keep?.active && (ST.mode === 'model' || ST.mode === 'pick') && !document.querySelector('dialog[open], .modal.show');
  const current = () => {
    const id = ST.mode === 'pick' ? ST.editing : ST.sel?.kind === 'feature' ? ST.sel.id : null;
    const f = id && P.featureById(ST.part, id);
    return f && !f.linked && AGAIN_TYPES.has(f.type) ? f : null;
  };

  async function again(id) {
    if (ST.mode === 'pick') endPick();
    cancelPicks();
    await built();
    const f = P.featureById(ST.part, id);
    if (!f) return;
    const type = f.type, props = restartProps(f), was = ST.part.features.length;
    ST.sel = null; ST.pick = null; ST.multi = []; ST.view?.setHighlight(null);
    ST.restart = { type, props };   // kept for the tool's next start when it cannot open now (no free sketch, nothing to pick yet)
    restarted = null;
    status('');
    if (!AGAIN_TOOLS[type].sketch || freeSketch(ST.part, P, ST)) newFeature(type, {});
    if (ST.part.features.length > was) {
      const made = ST.sel?.kind === 'feature' ? ST.sel.id : ST.mode === 'pick' ? ST.editing : null;
      if (!made) return;
      restarted = { id: made, was: null, top: null };
      await built(); await new Promise((res) => setTimeout(res, 0)); await built();
      const g = P.featureById(ST.part, made);
      if (restarted?.id === made && g) { restarted.was = JSON.stringify(g); restarted.top = undoTop(); }
    } else if (drafting()) {
      ST.restart = null;   // the tool shows its preview first: the same numbers are in it
    } else {
      renderAll();
      const why = said();   // the tool's own words for why it did not open are kept
      status((why ? why + ' ' : '') + t('again.armed', { name: P.FEATURE_LABELS[type] }), true);
    }
  }

  /** Escape on a restarted step nothing was done with: it goes, and its undo step with it. */
  function drop() {
    const r = restarted;
    restarted = null;
    if (!r || slotOpen()) return false;
    const f = P.featureById(ST.part, r.id);
    if (!f || (ST.editing !== r.id && ST.sel?.id !== r.id)) return false;
    const picking = ST.mode === 'pick' && ST.editing === r.id;
    const untouched = picking ? emptyPick(f) : !FIRST.has(f.type) && r.was === JSON.stringify(f);
    if (!untouched || ST.part.features[ST.part.features.length - 1]?.id !== f.id) return false;
    if (picking) endPick();
    cancelPicks();
    ST.sel = null;
    if (!undoIfTop(r.top)) commit(t('app.undo.delete'), () => P.deleteFeatures(ST.part, [r.id], true));
    renderAll();
    status(t(picking ? 'again.ended' : 'again.dropped'), true);
    return true;
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ST.restart = null;
      if (drop()) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (e.key !== 'Enter' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || !usable()) return;
    const tgt = e.target, inPanel = !!tgt && ui.props.contains(tgt);
    if (tgt && (tgt.tagName === 'BUTTON' || tgt.tagName === 'A' || tgt.tagName === 'TEXTAREA')) return;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'SELECT') && !inPanel) return;
    const f = current();
    if (!f) return;
    e.preventDefault(); e.stopPropagation();
    if (inPanel && tgt.tagName === 'INPUT') {   // the number in the box is set first
      let changed = false;
      tgt.addEventListener('change', () => { changed = true; }, { once: true });
      tgt.blur();
      if (!changed && tgt.ccEnterSets) tgt.dispatchEvent(new Event('change', { bubbles: true }));
    }
    again(f.id);
  }, true);

  // the OK button of a feature's Properties: closes them (every change is applied already)
  const close = () => {
    restarted = null;
    if (ST.mode === 'pick') endPick();
    ST.sel = null; ST.pick = null; ST.multi = []; ST.view?.setHighlight(null);
    renderAll();
  };

  document.addEventListener('click', (e) => {
    if (e.shiftKey && e.target?.closest?.('[data-combine-apply]')) {   // the preview card's own OK: the step is made first
      const n = ST.part.features.length;
      setTimeout(() => { const g = ST.part.features.length > n && current(); if (g && usable()) again(g.id); }, 0);
      return;
    }
    if (e.target?.closest?.('[data-feature-ok]')) {
      const f = current();
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey && f && usable()) again(f.id); else close();
      return;
    }
    if (!e.shiftKey || ST.mode !== 'pick' || !e.target?.closest?.('[data-cmd="pick-done"], [data-touch="done"]')) return;
    const f = current();
    if (!f) return;
    e.preventDefault(); e.stopPropagation();
    again(f.id);
  }, true);
}
