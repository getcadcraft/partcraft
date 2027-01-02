/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pick-ui.js: partcraft.js's 9 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountPick(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { copyWords } from './copy-faces-words.js';   // 0.16 MW.1583
import { vecWords } from './moveface-words.js';   // 0.16 MW.1672
import { hasFaces } from './pattern-faces-file.js';   // 0.16 MW.1329
import { MIRRORPICK, mirrorPlaneOfHit } from './mirror-faces-ui.js';   // 0.16 MW.1582
import { mirrorWords } from './mirror-faces-words.js';
import { faceRefAt } from './kernel.js';
import { MERGE_TYPES } from './directface.js';   // 0.16 MW.921
import { CUTPICK } from './splitface.js';   // 0.15 MW.820
import { WALLPICK, defaultWall } from './shell-walls.js';   // 0.15 MW.894
import * as V from './vec.js';
import { edgeRef, faceRef, findEdge, findFace } from './brep.js';
import { trayStrings } from './tray.js';   // 0.16 MW.1728
import { resizeholeStart } from './resizehole.js';   // 0.15 MW.811
import { fullRound } from './resizehole-mesh.js';   // MW.1392
import { wordsOfFace } from './directface-mesh.js';
import { blendAt, blendBesideEdge } from './reblend.js';   // 0.16 MW.1353
import { rimOfEdge } from './scaleface.js';   // 0.16 MW.1331
import * as P from './part.js';
import { t } from './i18n.js';
import { parallelEdges, bodyEdges } from './select-parallel.js';   // 0.14 MW.120
import { faceEdges, faceClick, sheetCorners, sheetOfBuild } from './face-edges.js';   // MW.653, MW.1578
import { sheetWords } from './sheet-corners-words.js';   // MW.1578
import { edgeprofilePreview } from './edgeprofile-ui.js';   // 0.15 MW.335
import { cornerPoints, cornerNear, cornerRef, findCornerPoint, cornerShape } from './corner-cut.js';   // MW.769
import { WELD_MAX_PICKS, hiddenGeometry } from './bodies.js';
import { faceIndicesOf, edgeIndicesOf, RuleError } from './select-rules.js';   // 0.14 MW.309
import { tangentEdges, tangentFaces, loopEdges } from './select-chain.js';   // 0.15 ORS4.34

export function mountPick(ctx) {
  const { ST, status, exact, named, exactWhy, rebuild, commit, renderAll, focusStage, notInDesign } = ctx;

  // ---------------------------------------------------------------- 3D picking
  function isFlatFace(hit) {
    if (!hit || hit.kind !== 'face') return false;
    if (named() && hit.face !== undefined) return ST.regen.faces[hit.face]?.type === 'plane';
    if (hit.feature && ST.regen && faceRefAt(ST.regen, hit.feature, hit.normal, hit.point).kind === 'face') return true;
    // a facet of a curved surface has at least one smooth neighbour
    const mesh = ST.regen?.mesh;
    if (!mesh) return false;
    const grp = ST.view.planarGroups();
    const g = grp.groups[hit.group];
    const inG = new Set(g.tris);
    const I = mesh.indices;
    const key = (a, b) => (a < b ? a + ',' + b : b + ',' + a);
    const edgeTri = new Map();
    for (let t = 0; t < I.length / 3; t++) for (let k = 0; k < 3; k++) { const kk = key(I[t * 3 + k], I[t * 3 + (k + 1) % 3]); if (!edgeTri.has(kk)) edgeTri.set(kk, []); edgeTri.get(kk).push(t); }
    for (const t of g.tris) for (let k = 0; k < 3; k++) {
      for (const o of edgeTri.get(key(I[t * 3 + k], I[t * 3 + (k + 1) % 3])) || []) {
        if (inG.has(o)) continue;
        const n2 = grp.groups[grp.faceOf[o]].n;
        if (V.dot(n2, g.n) > Math.cos(20 * Math.PI / 180)) return false;
      }
    }
    return true;
  }

  /** Hover / highlight of a whole exact edge (all its segments), else the one segment. */
  const edgeHover = (h) => (named() && h.edge !== undefined ? { kind: 'edges', edges: [h.edge] } : h);
  function edgePick(i) {
    const e = ST.regen.edges[i];
    return { kind: 'edge', a: e.a, b: e.b, edge: i, ref: edgeRef(e), info: e };
  }
  function facePickAt(fi) {
    const f = ST.regen.faces[fi];
    return f ? { kind: 'face', face: fi, ref: faceRef(f), info: f } : null;
  }
  /** Marks in the view: Shift-picked edges/faces, and the references of the feature being picked for. */
  function showMarks() {
    if (!named()) { ST.view.setMarks(null); return; }
    const edges = [], faces = [];
    for (const m of ST.multi) { if (m.kind === 'edge') edges.push(m.edge); else if (m.kind === 'face') faces.push(m.face); }   // 0.14 MW.214: a Ctrl+click selection can hold points too
    if (ST.mode === 'pick') {
      const f = P.featureById(ST.part, ST.editing);
      if (isPickedWeld(f)) for (const x of f.picks) if (x.edge) { const i = findEdge(ST.regen.edges, x.edge); if (i >= 0) edges.push(i); }
      if (f?.edges) for (const r of f.edges) { const i = findEdge(ST.regen.edges, r); if (i >= 0) edges.push(i); }
      if (f?.faces) for (const r of f.faces) { const i = findFace(ST.regen.faces, r); if (i >= 0) faces.push(i); }
      if (isCornerCut(f)) {   // MW.769: a picked corner is marked by its three edges
        const points = cornerPoints(ST.regen.edges);
        for (const c of f.corners || []) for (const x of findCornerPoint(points, c)?.ends || []) edges.push(x.ei);
      }
    }
    ST.view.setMarks(edges.length || faces.length ? { edges, faces } : null);
    edgeprofilePreview(ST);   // 0.15 MW.335: the cut, shaded, while its edges are picked
  }

  /** The selected feature, when it takes references picked in the view (patterns, mirror). */
  function refFeature() {
    if (ST.sel?.kind !== 'feature') return null;
    const f = P.featureById(ST.part, ST.sel.id);
    return f && ['lpattern', 'cpattern', 'mirror', 'offsetface'].includes(f.type) ? f : null;   // offsetface: Replace face takes a picked face (0.17 ORS4.27)
  }

  // ---------------------------------------------------------------- picking references (fillet / chamfer / shell)
  /** Show the part as it is before the feature, so its edges or faces can be clicked on and off. */
  function startPick(id) {
    const f = P.featureById(ST.part, id);
    const tray = f?.type === 'hardware' && f.kind === 'tray';   // 0.16 MW.1728: one click on a rim face
    if (!f || !(tray || ctx.PICKERS.has(f.type) || hasFaces(f) || isPickedWeld(f)) || notInDesign()) return;
    CUTPICK.id = null; WALLPICK.id = null; MIRRORPICK.id = null;
    if (!ST.useExact && !((tray || ctx.PICK_ON_MESH.has(f.type) || hasFaces(f) || isPickedWeld(f)) && named())) { status(exactWhy(t('kernel.what.pick'), exact.state === 'loading' ? t('app.pick.needs_exact_loading') : t('app.pick.needs_exact_off'))); return; }
    if (ST.mode === 'sketch') ctx.exitSketch();
    ST.mode = 'pick'; ST.editing = id; ST.sel = { kind: 'feature', id };
    ST.pick = null; ST.multi = []; ST.view.setHighlight(null);
    rebuild(); renderAll();
    status(tray ? (trayStrings(), t('hardware.ui.tray.pick_start', { name: f.name })) : f.type === 'offsetface' ? t('offsetface.ui.pick_faces', { name: f.name }) : isPickedWeld(f) ? t('ui.bodies.weld.pick_status', { name: f.name }) : hasFaces(f) && f.type === 'mirror' ? mirrorWords('mirror.faces.pick_start', { name: f.name }) : hasFaces(f) ? t('pattern.faces.pick_start', { name: f.name }) : f.type === 'edgeprofile' ? t('edgeprofile.ui.pick_start', { name: f.name }) : f.type === 'thread' ? t('thread.ui.pick_start', { name: f.name }) : f.type === 'draft' ? t('app.pick.start_draft', { name: f.name }) : f.type === 'shell' ? t('app.pick.start_shell', { name: f.name }) : f.type === 'defeature' ? t('app.pick.start_defeature', { name: f.name }) : f.type === 'cornerrelief' ? t('app.pick.start_corner', { name: f.name }) : f.type === 'knurl' ? t('knurl.ui.pick_start', { name: f.name }) : f.type === 'emboss' ? t('emboss.ui.pick_start', { name: f.name }) : f.type === 'splitface' ? t('splitface.ui.pick_start', { name: f.name }) : f.type === 'scaleface' ? t('scaleface.ui.pick_start2', { name: f.name }) : f.type === 'moveface' ? (f.copy ? copyWords('moveface.copy.pick_start', { name: f.name }) : vecWords('moveface.vec.pick_faces', { name: f.name })) : f.type === 'reblend' ? t('reblend.ui.pick_start', { name: f.name }) : f.type === 'resizehole' ? t('resizehole.ui.pick_start', { name: f.name }) : f.type === 'offsetface' ? t('offsetface.ui.pick_start', { name: f.name }) : f.type === 'mergefaces' ? t('mergefaces.ui.pick_start', { name: f.name }) : isCornerCut(f) ? t('app.pick.start_corners', { name: f.name }) : t('app.pick.start_edges', { name: f.name }), true);
    focusStage();
  }
  function endPick() {
    if (ST.mode !== 'pick') return;
    CUTPICK.id = null; WALLPICK.id = null; MIRRORPICK.id = null;
    const id = ST.editing;
    ST.mode = 'model'; ST.editing = null;
    ST.sel = id && P.featureById(ST.part, id) ? { kind: 'feature', id } : null;
    ST.view.setHover(null);
    rebuild(); renderAll(); status('');
  }
  const draftByEdges = (f) => f?.type === 'draft' && !!f.kind && f.kind !== 'under';   // MW.1652; MW.1737: Fill under round sides takes faces
  const draftPicking = () => { const f = ST.mode === 'pick' ? P.featureById(ST.part, ST.editing) : null; return draftByEdges(f) ? f : null; };
  // ---------------------------------------------------------------- 0.16: Weld along picked edges
  const isPickedWeld = (f) => f?.type === 'weld' && f.picked === true;
  /** A click on an edge adds it to the welds' picks, or drops it when it is there already. Straight edges of parts only. */
  function pickWeldEdge(f, h) {
    const e = h?.kind === 'edge' && h.edge !== undefined ? ST.regen.edges[h.edge] : null;
    if (!e) { status(t('app.pick.click_edge'), true); return; }
    const at = f.picks.findIndex((p) => p.edge && findEdge(ST.regen.edges, p.edge) === h.edge);
    if (at < 0) {
      if (e.type !== 'line') { status(t('ui.bodies.weld.pick_straight'), true); return; }
      const body = ST.regen.faceBody?.[ST.regen.faces.findIndex((x) => x.name === e.faces[0])] || (ST.regen.bodies?.length === 1 ? ST.regen.bodies[0].id : null)
        || (ST.regen.bodies?.length ? null : ST.part.features.find((g) => g.type.startsWith('sheet'))?.id);   // MW.1690: a sheet part on the default engine lists no body
      if (!body || ST.part.features.find((g) => g.id === body.split(':')[0])?.type === 'weld') { status(t('ui.bodies.weld.pick_not_bead'), true); return; }
      if (f.picks.length >= WELD_MAX_PICKS) { status(t('ui.bodies.weld.pick_full', { n: WELD_MAX_PICKS }), true); return; }
      commit(t('ui.bodies.weld.pick_add'), () => { const g = P.featureById(ST.part, f.id); g.picks.push({ body, edge: edgeRef(e) }); });
    } else commit(t('ui.bodies.weld.pick_remove'), () => { P.featureById(ST.part, f.id).picks.splice(at, 1); });
    status(t('ui.bodies.weld.pick_count', { name: f.name, n: P.featureById(ST.part, f.id).picks.length }), true);
  }

  // ---------------------------------------------------------------- MW.769: picking corners
  const isCornerCut = (f) => f?.type === 'chamfer' && f.mode === 'corner';
  /** The corner under the pointer: a corner of the part before this feature, or null. */
  function cornerUnder(ev) {
    const hit = ev && ST.view.vertexAt(ev.clientX, ev.clientY);
    return hit && named() ? cornerNear(cornerPoints(ST.regen.edges), hit.p, 1e-3) : null;
  }
  /** A click while a Corner chamfer is picking: the corner is added, or dropped when it is in the list already. A corner that
   *  cannot be cut is refused here with the reason. */
  function pickCorner(f, ev) {
    const v = cornerUnder(ev);
    if (!v) { status(t('app.pick.click_corner'), true); return; }
    const points = cornerPoints(ST.regen.edges);
    const same = (c) => { const w = findCornerPoint(points, c); return !!w && V.len(V.sub(w.p, v.p)) < 1e-6; };
    const at = (f.corners || []).findIndex(same);
    if (at < 0) {
      const m = ST.regen.mesh, body = { faces: ST.regen.faces, edges: ST.regen.edges, ...(m?.triFace ? { mesh: m, triFace: m.triFace } : {}) };
      const c = cornerShape(body, v);
      if (c.error) { status(t('model.corner.' + c.error, { n: (f.corners?.length || 0) + 1 }), true); return; }
    }
    commit(at >= 0 ? t('app.undo.drop_corner') : t('app.undo.add_corner'), () => { const g = P.featureById(ST.part, f.id); g.corners = g.corners || []; if (at >= 0) g.corners.splice(at, 1); else g.corners.push(cornerRef(v)); });
    status(t('app.pick.corners_count', { name: f.name, n: P.featureById(ST.part, f.id).corners.length }), true);
  }

  /** MW.653: every edge round the clicked face that the feature can take, added in one undo step. */
  function pickFaceEdges(f, h) {
    const found = faceEdges(ST.regen, h.face);
    if (f.type === 'edgeprofile') { const n = found.edges.length; found.edges = found.edges.filter((i) => ST.regen.edges[i].type === 'line'); found.left += n - found.edges.length; }   // 0.15 MW.335: straight edges only
    const have = new Set(f.edges.map((r) => findEdge(ST.regen.edges, r)));
    const fresh = found.edges.filter((i) => !have.has(i));
    if (fresh.length) commit(t('app.undo.add_face_edges'), () => { const g = P.featureById(ST.part, f.id); for (const i of fresh) g.edges.push(edgeRef(ST.regen.edges[i])); });
    const n = P.featureById(ST.part, f.id).edges.length;
    const said = !found.edges.length ? t('app.pick.face_edges_none', { name: f.name }) : fresh.length ? t('app.pick.face_edges_added', { added: fresh.length, name: f.name, n }) : t('app.pick.face_edges_all', { name: f.name, n });
    status(found.left ? said + ' ' + t('app.pick.face_edges_left', { n: found.left }) : said, true);
  }

  /** MW.1578: the free corners of the clicked sheet panel face; the same face again takes them off. */
  function pickSheetCorners(f, h, state) {
    const found = sheetCorners(ST.regen, h.face, { state, inside: faceClick.inside });
    if (!found) { status(sheetWords('app.pick.sheet_corners_face'), true); return; }
    if (!found.edges.length) { status(sheetWords('app.pick.sheet_corners_none'), true); return; }
    const face = ST.regen.faces[h.face].name, have = f.edges.map((r) => findEdge(ST.regen.edges, r));
    const fresh = found.edges.filter((i) => !have.includes(i)), last = faceClick.added;
    const count = () => P.featureById(ST.part, f.id).edges.length;
    if (fresh.length) {
      commit(t('app.undo.add_face_edges'), () => { const g = P.featureById(ST.part, f.id); for (const i of fresh) g.edges.push(edgeRef(ST.regen.edges[i])); });
      faceClick.added = { id: f.id, face };
      status(sheetWords('app.pick.sheet_corners_added', { added: fresh.length, name: f.name, n: count() }), true);
    } else if (last && last.id === f.id && last.face !== face) {   // the other big face of the panel: the same corners, not twice
      status(sheetWords('app.pick.sheet_corners_same', { name: f.name, n: count() }), true);
    } else {
      const off = new Set(found.edges);
      commit(t('app.undo.drop_edge'), () => { const g = P.featureById(ST.part, f.id); g.edges = g.edges.filter((r, k) => !off.has(have[k])); });
      faceClick.added = null;
      status(sheetWords('app.pick.sheet_corners_removed', { removed: off.size, name: f.name, n: count() }), true);
    }
  }

  /** 0.16 MW.1353: a click on a round or chamfer face, or an edge along its side; again drops it. The first sets kind and size. */
  function pickBlend(f, h) {
    let face, found;
    if (h?.kind === 'face' && h.face !== undefined) {
      face = h.face; found = blendAt(ST.regen, face);
    } else if (h?.kind === 'edge' && h.edge !== undefined) {
      const hit = blendBesideEdge(ST.regen, h.edge);
      if (hit) ({ face, found } = hit);
      else found = { why: 'not_blend' };
    } else { status(t('app.pick.click_face'), true); return; }
    const fc = face !== undefined ? ST.regen.faces[face] : null;
    const i = fc ? f.faces.findIndex((r) => findFace(ST.regen.faces, r) === face) : -1;
    if (i < 0 && !found.kind) { status(t('reblend.ui.not_blend', { why: t(found.why === 'not_blend' ? 'reblend.why.not_blend' : 'defeature.why.' + found.why) }), true); return; }
    if (i < 0 && !fc.name) { status(t('app.pick.face_unnamed'), true); return; }
    commit(i >= 0 ? t('app.undo.drop_face') : t('app.undo.add_face'), () => {
      const g = P.featureById(ST.part, f.id);
      if (i >= 0) { g.faces.splice(i, 1); if (!g.faces.length) Object.assign(g, { kind: '', size: 0 }); return; }
      if (!g.faces.length) Object.assign(g, { kind: found.kind, size: found.size });
      g.faces.push(faceRef(fc));
    });
    status(t('app.pick.faces_open', { name: f.name, n: P.featureById(ST.part, f.id).faces.length }), true);
  }

  function pickRef(h, ev) {
    const f = P.featureById(ST.part, ST.editing);
    if (!f || !named()) return;
    if (f.type === 'mirror' && MIRRORPICK.id === f.id) {   // MW.1582: the plane field is waiting, so this click is the plane, never a face to mirror
      const plane = mirrorPlaneOfHit(ST, h, isFlatFace, true);
      if (!plane) { status(mirrorWords('mirror.faces.plane_flat'), true); return; }
      MIRRORPICK.id = null;
      commit(t('app.mirror.plane'), () => { P.featureById(ST.part, f.id).plane = plane; });
      status(mirrorWords('mirror.faces.pick_start', { name: f.name }), true);
      return;
    }
    if (isCornerCut(f)) { pickCorner(f, ev); return; }
    if (isPickedWeld(f)) { pickWeldEdge(f, h); return; }
    if (f.type === 'fillet' && Array.isArray(f.full)) {   // MW.891: a Full round takes faces
      if (!h || h.kind !== 'face' || h.face === undefined) { status(t('app.pick.click_face'), true); return; }
      const fc = ST.regen.faces[h.face];
      if (!fc?.name) { status(t('app.pick.face_unnamed'), true); return; }
      const i = f.full.findIndex((r) => findFace(ST.regen.faces, r) === h.face);
      commit(i >= 0 ? t('app.undo.drop_face') : t('app.undo.add_face'), () => { const g = P.featureById(ST.part, f.id); if (i >= 0) g.full.splice(i, 1); else g.full.push(faceRef(fc)); });
      status(t('app.pick.faces_open', { name: f.name, n: P.featureById(ST.part, f.id).full.length }), true);
      return;
    }
    if (faceClick.sheet && !ev?.altKey && (f.type === 'fillet' || f.type === 'chamfer') && h?.kind === 'face' && h.face !== undefined) {   // MW.1578
      const state = sheetOfBuild(ST.part, ST.regen);
      if (state) { pickSheetCorners(f, h, state); return; }
    }
    if ((f.type === 'fillet' || f.type === 'chamfer' || f.type === 'edgeprofile') && h?.kind === 'face' && h.face !== undefined && (ev?.altKey || faceClick.on)) { pickFaceEdges(f, h); return; }   // MW.653
    if (f.type === 'scaleface' && h?.kind === 'edge' && h.edge !== undefined) {   // 0.16 MW.1331: a circle edge is a rim: its wall, that end only
      const rim = rimOfEdge(ST.regen.edges[h.edge], ST.regen.faces);
      if (rim) {
        commit(t('app.undo.add_face'), () => { const g = P.featureById(ST.part, f.id); g.faces = [faceRef(rim.face)]; g.end = rim.end; delete g.inner; delete g.about; });
        status(t('scaleface.ui.rim_picked', { name: f.name }), true);
        return;
      }
    }
    if (f.type === 'hardware' && f.kind === 'tray') {   // 0.16 MW.1728: the flat rim the tray goes into; where it was clicked says which hollow
      if (!h || h.kind !== 'face' || h.face === undefined) { status(t('app.pick.click_face'), true); return; }
      const fc = ST.regen.faces[h.face];
      if (!fc?.name) { status(t('app.pick.face_unnamed'), true); return; }
      trayStrings();
      if (fc.type !== 'plane') { status(t('hardware.err.tray_rim_flat'), true); return; }
      commit(t('hardware.undo.choice'), () => { const g = P.featureById(ST.part, f.id); g.trFor = 'rim'; g.trRim = faceRef(fc); g.trRimAt = h.point ? h.point.map((x) => +x.toFixed(4)) : null; });
      endPick();
      status(t('hardware.ui.tray.picked', { name: f.name, face: wordsOfFace(ST.part, fc.name) }), true);
      return;
    }
    if (f.type === 'reblend') { pickBlend(f, h); return; }   // 0.16 MW.1353
    if (draftByEdges(f) && (f.kind === 'parting' || h?.kind === 'edge')) {   // MW.1652: the edges a draft turns about (Fixed edges takes faces too)
      if (!h || h.kind !== 'edge' || h.edge === undefined) { status(t('app.pick.click_edge'), true); return; }
      const e = ST.regen.edges[h.edge], i = (f.edges || []).findIndex((r) => findEdge(ST.regen.edges, r) === h.edge);
      commit(i >= 0 ? t('app.undo.drop_edge') : t('app.undo.add_edge'), () => { const g = P.featureById(ST.part, f.id); g.edges = g.edges || []; if (i >= 0) g.edges.splice(i, 1); else g.edges.push(edgeRef(e)); });
      status(t('app.pick.edges_count', { name: f.name, n: P.featureById(ST.part, f.id).edges.length }), true);
      return;
    }
    if (ctx.FACE_PICKERS.has(f.type) || hasFaces(f)) {
      if (!h || h.kind !== 'face' || h.face === undefined) { status(t('app.pick.click_face'), true); return; }
      const fc = ST.regen.faces[h.face];
      if (!fc?.name) { status(t('app.pick.face_unnamed'), true); return; }
      if (f.type === 'thread' && fc.type !== 'cylinder' && fc.type !== 'cone') { status(t('thread.ui.pick_round'), true); return; }   // 0.17 MW.1173: a cone too
      if (f.type === 'scaleface' && !['plane', 'cylinder', 'cone'].includes(fc.type)) { status(t('scaleface.err.kind', { face: fc.name }), true); return; }   // 0.14 MW.400, MW.1331
      if (f.type === 'moveface' && !f.copy && f.turn && fc.type !== 'plane') { status(t('moveface.err.not_flat', { face: fc.name }), true); return; }   // 0.15 MW.790; MW.1672: a move takes any face
      if (f.type === 'splitface') {   // 0.15 MW.820
        const cutting = CUTPICK.id === f.id;
        if (fc.type !== 'plane') { status(t(cutting ? 'splitface.err.cutter_round' : 'splitface.err.not_flat', { face: fc.name }), true); return; }
        if (cutting) {
          if (f.faces.some((r) => findFace(ST.regen.faces, r) === h.face)) { status(t('splitface.err.cutter_self', { face: fc.name }), true); return; }
          CUTPICK.id = null;
          commit(t('splitface.undo.cutter'), () => { const g = P.featureById(ST.part, f.id); g.tool = { kind: 'face', face: faceRef(fc) }; delete g.sketch; });
          status(t('app.pick.faces_open', { name: f.name, n: f.faces.length }), true);
          return;
        }
      }
      if (f.type === 'offsetface' && !f.to && fc.type !== 'plane' && !fullRound(ST.regen.faces, ST.regen.mesh, h.face)) { status(t('offsetface.err.round_kind', { face: wordsOfFace(ST.part, fc.name) }) + ' ' + t('offsetface.ui.flatten_hint'), true); return; }   // MW.1392; MW.2073: with a target any curved face
      if (f.type === 'offsetface' && fc.type === 'cylinder' && h.point) ST.offsetArm = [...h.point];   // MW.1392: where the arrow stands
      if (f.type === 'mergefaces' && !MERGE_TYPES.has(fc.type)) { status(t('mergefaces.err.not_flat', { face: fc.name }), true); return; }   // 0.15 ORS4.27
      if (f.type === 'resizehole' && fc.type !== 'cylinder') { status(t('resizehole.err.not_round', { face: fc.name }), true); return; }   // 0.15 MW.811
      if (f.type === 'shell' && WALLPICK.id === f.id) {   // 0.15 MW.894: a flat face for a wall of its own; a face picked into one list leaves the other
        if (fc.type !== 'plane') { status(t('kernel.mesh.shell_wall_flat', { face: fc.name }), true); return; }
        if (f.outward) { status(t('kernel.mesh.shell_wall_outward'), true); return; }
        const k = (f.walls || []).findIndex((r) => findFace(ST.regen.faces, r) === h.face);
        commit(k >= 0 ? t('app.undo.drop_wall_face') : t('app.undo.add_wall_face'), () => {
          const g = P.featureById(ST.part, f.id);
          if (k >= 0) { g.walls.splice(k, 1); if (!g.walls.length) delete g.walls; return; }
          const o = g.faces.findIndex((r) => findFace(ST.regen.faces, r) === h.face);
          if (o >= 0) g.faces.splice(o, 1);
          g.walls = g.walls || []; g.walls.push({ ...faceRef(fc), t: defaultWall(g) });
        });
        status(t('app.shell.walls_count', { name: f.name, n: (P.featureById(ST.part, f.id).walls || []).length }), true);
        return;
      }
      const i = f.faces.findIndex((r) => findFace(ST.regen.faces, r) === h.face);
      if (f.type === 'moveface' && !f.copy && !f.turn && i < 0 && fc.type !== 'plane') {   // 0.16 MW.1672: a curved face has no "straight out"
        const sw = f.dir === 'normal';
        commit(t('app.undo.add_face'), () => { const g = P.featureById(ST.part, f.id); g.faces.push(faceRef(fc)); g.curved = true; if (sw) { g.dir = { v: [0, 0, 0] }; delete g.distance; } });
        status(sw ? vecWords('moveface.vec.switched') : t('app.pick.faces_open', { name: f.name, n: P.featureById(ST.part, f.id).faces.length }), true);
        return;
      }
      if (f.type === 'moveface' && f.curved && i >= 0) {   // 0.16 MW.1672: the last curved face dropped takes its mark with it
        commit(t('app.undo.drop_face'), () => { const g = P.featureById(ST.part, f.id); g.faces.splice(i, 1); if (!g.faces.some((r) => ST.regen.faces[findFace(ST.regen.faces, r)]?.type !== 'plane')) delete g.curved; });
        status(t('app.pick.faces_open', { name: f.name, n: P.featureById(ST.part, f.id).faces.length }), true);
        return;
      }
      commit(i >= 0 ? t('app.undo.drop_face') : t('app.undo.add_face'), () => { const g = P.featureById(ST.part, f.id); if (i >= 0) g.faces.splice(i, 1); else { if (g.type === 'scaleface') g.faces.length = 0; if (g.type === 'scaleface') { delete g.end; delete g.inner; } if (g.type === 'resizehole') { g.faces.length = 0; Object.assign(g, resizeholeStart(fc)); } g.faces.push(faceRef(fc)); if (g.type === 'shell' && g.walls) { g.walls = g.walls.filter((r) => findFace(ST.regen.faces, r) !== h.face); if (!g.walls.length) delete g.walls; } if (g.type === 'emboss' && g.faces.length === 1) g.method = fc.type === 'plane' ? 'project' : 'wrap'; if (g.type === 'emboss' && g.faces.length === 1 && fc.type === 'other' && h.point) g.spot = h.point.map((x) => +x.toFixed(6)); } });   // 0.13 ORS4.26: the first face says flat or round
      status(t('app.pick.faces_open', { name: f.name, n: P.featureById(ST.part, f.id).faces.length }), true);
      return;
    }
    if (!h || h.kind !== 'edge' || h.edge === undefined) { status(t('app.pick.click_edge'), true); return; }
    const e = ST.regen.edges[h.edge];
    const i = f.edges.findIndex((r) => findEdge(ST.regen.edges, r) === h.edge);
    commit(i >= 0 ? t('app.undo.drop_edge') : t('app.undo.add_edge'), () => { const g = P.featureById(ST.part, f.id); if (i >= 0) g.edges.splice(i, 1); else g.edges.push(edgeRef(e)); });
    status(t('app.pick.edges_count', { name: f.name, n: P.featureById(ST.part, f.id).edges.length }), true);
  }

  /** 0.14 MW.379: a named selection chosen while a tool asks for faces or edges: the tool takes the members of its kind, one undo step. */
  function pickFromSet(r, set) {
    const f = P.featureById(ST.part, ST.editing);
    if (!f || !named()) return 0;
    const faceTool = (ctx.FACE_PICKERS.has(f.type) || hasFaces(f)) && !(draftByEdges(f) && r.edges.length);   // MW.1652
    if (f.type === 'scaleface' || f.type === 'resizehole' || f.type === 'reblend' || f.type === 'thread' || isCornerCut(f)) { status(t('mw379.status.tool_no', { name: f.name }), true); return 0; }   // those take one face of a kind: click it
    const want = faceTool ? r.faces : r.edges;
    const have = (faceTool ? f.faces : f.edges).map((ref) => (faceTool ? findFace(ST.regen.faces, ref) : findEdge(ST.regen.edges, ref)));
    const fresh = want.filter((i, k) => !have.includes(i) && want.indexOf(i) === k);
    if (!want.length) { status(t(faceTool ? 'mw379.status.no_faces' : 'mw379.status.no_edges', { name: set.name }), true); return 0; }
    if (!fresh.length) { status(t('mw379.status.pick_same', { name: set.name }), true); return 0; }
    commit(t('mw379.undo.pick_set'), () => {
      const g = P.featureById(ST.part, f.id);
      for (const i of fresh) { if (faceTool) g.faces.push(faceRef(ST.regen.faces[i])); else g.edges.push(edgeRef(ST.regen.edges[i])); }
    });
    status(t('mw379.status.picked', { name: set.name, n: fresh.length, feature: f.name }), true);
    return fresh.length;
  }

  // ---------------------------------------------------------------- 0.14 MW.120: Select parallel edges
  /** The edge pick the command starts from: the first Shift pick when that is an edge, else the clicked one. */
  function parallelSeed() {
    if (ST.mode !== 'model' || !named()) return null;
    const s = ST.multi.length ? ST.multi.find((m) => m.kind === 'edge') : ST.pick;   // 0.14 MW.214: the first edge of a mixed selection
    return s?.kind === 'edge' && s.edge !== undefined ? s : null;
  }
  /** Add every other straight edge of the seed's body that runs the same way to the picks (nothing in the part changes). */
  function selectParallel() {
    const seed = parallelSeed();
    if (!seed) { status(t('app.pick.parallel_need')); return; }
    const same = bodyEdges(ST.regen, seed.edge), hidden = hiddenGeometry(ST.part, ST.regen);
    const only = hidden ? new Set([...(same || ST.regen.edges.keys())].filter((i) => !hidden.edges.has(i))) : same;
    const found = parallelEdges(ST.regen.edges, seed.edge, { only });
    if (found.error) { status(t('app.pick.parallel_need')); return; }
    if (!found.length) { status(t('app.pick.parallel_none')); return; }
    const picks = ST.multi.length ? [...ST.multi] : [edgePick(seed.edge)];
    const have = new Set(picks.map((m) => m.edge));
    const added = found.filter((i) => !have.has(i));
    ST.multi = [...picks, ...added.map(edgePick)];
    ST.pick = null; ST.view.setHighlight(null);
    showMarks(); ctx.renderProps();
    status(added.length ? t('app.pick.parallel_added', { n: added.length }) : t('app.pick.parallel_all'));
  }
  /** The command's button follows the pick (a pick redraws the panel, not the toolbar). */
  function syncParallel() {
    const ok = !!parallelSeed() && ST.ws === ctx.DESIGN;
    for (const b of ctx.ui.tools.querySelectorAll('[data-cmd="select-parallel"]')) {
      b.disabled = !ok;
      if (ok) b.removeAttribute('title'); else b.setAttribute('title', t('app.pick.parallel_need'));
    }
  }


  // ---------------------------------------------------------------- 0.14 MW.309: Select by rule
  /** "edges where <rule>" / "faces where <rule>" → { kind, rule, indices } on the body as it is now, or { error }. The script picks with the same code. */
  function ruleMatches(text) {
    const m = /^\s*(edges|faces)\s+where\s+([\s\S]*)$/i.exec(text);
    if (!m) return { error: t('app.rule.form') };
    const kind = m[1].toLowerCase(), rule = m[2].trim();
    try {
      const m = ST.regen.mesh, body = { faces: ST.regen.faces, edges: ST.regen.edges, ...(m?.triFace ? { mesh: m, triFace: m.triFace } : {}) };   // 0.15 ORS4.34: the mesh gives `sharp` the normals of curved faces
      return { kind, rule, indices: kind === 'edges' ? edgeIndicesOf(body, rule) : faceIndicesOf(body, rule) };
    } catch (e) { if (e instanceof RuleError) return { error: e.message }; throw e; }
  }
  let ruleBox = null;
  function closeRuleBox() { if (ruleBox) { ruleBox.remove(); ruleBox = null; ST.view?.setMarks(null); showMarks(); } }
  /** A small box: type a rule, the matches light up with a count; Select makes them the selection; Copy puts the script line on the clipboard. */
  function selectByRule(start = null) {   // start: the rule text the box opens with (Select sharp edges)
    if (ST.mode !== 'model' || !named() || !ST.regen?.faces) { status(t('app.rule.need_body')); return; }
    if (ruleBox) { if (start) { ruleBox.querySelector('input').value = start; ruleBox.querySelector('input').dispatchEvent(new Event('input')); } ruleBox.querySelector('input').focus(); return; }
    const box = document.createElement('div');
    box.className = 'pc-rule-box card shadow';   // i18n-ignore: CSS class names (scanner misread)
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', t('app.rule.title'));
    box.style.cssText = 'position:fixed;right:1rem;top:5rem;z-index:1080;width:min(30rem,92vw);padding:.75rem;';
    box.innerHTML = '<label class="form-label fw-semibold" for="pc-rule-input"></label>'
      + '<input id="pc-rule-input" class="form-control form-control-sm font-monospace" type="text" spellcheck="false" autocomplete="off" value="faces where top">'
      + '<div class="small mt-1" data-rule-count aria-live="polite"></div>'
      + '<div class="d-flex gap-2 mt-2"><button type="button" class="btn btn-sm btn-primary" data-rule-select></button>'
      + '<button type="button" class="btn btn-sm btn-outline-secondary" data-rule-copy></button>'
      + '<button type="button" class="btn btn-sm btn-outline-secondary ms-auto" data-rule-close></button></div>';
    box.querySelector('label').textContent = t('app.rule.title');
    box.querySelector('[data-rule-select]').textContent = t('app.rule.select');
    box.querySelector('[data-rule-copy]').textContent = t('app.rule.copy');
    box.querySelector('[data-rule-close]').textContent = t('app.rule.close');
    const input = box.querySelector('input'), count = box.querySelector('[data-rule-count]');
    const light = () => {
      const r = ruleMatches(input.value);
      box.dataset.matches = r.indices ? String(r.indices.length) : '';
      if (r.error) { count.textContent = r.error; ST.view.setMarks(null); return r; }
      count.textContent = t(r.kind === 'edges' ? 'app.rule.count_edges' : 'app.rule.count_faces', { n: r.indices.length });
      ST.view.setMarks(r.indices.length ? (r.kind === 'edges' ? { edges: r.indices, faces: [] } : { edges: [], faces: r.indices }) : null);
      return r;
    };
    input.addEventListener('input', light);
    box.querySelector('[data-rule-select]').addEventListener('click', () => {
      const r = light();
      if (r.error || !r.indices.length) { if (!r.error) status(t('app.rule.none', { rule: r.rule })); return; }
      ST.multi = r.indices.map((i) => (r.kind === 'edges' ? edgePick(i) : facePickAt(i))).filter(Boolean);
      ST.pick = null; ST.view.setHighlight(null);
      showMarks(); ctx.renderProps();
      status(t(r.kind === 'edges' ? 'app.rule.selected_edges' : 'app.rule.selected_faces', { n: r.indices.length }));
    });
    box.querySelector('[data-rule-copy]').addEventListener('click', async () => {
      const r = ruleMatches(input.value);
      if (r.error) { status(r.error); return; }
      const line = `${r.kind} where ${r.rule}`;   // i18n-ignore: rule text copied to the clipboard: the rule language's own syntax
      try { await navigator.clipboard.writeText(line); status(t('app.rule.copied', { line })); } catch { status(t('app.rule.copy_failed', { line })); }
    });
    box.querySelector('[data-rule-close]').addEventListener('click', closeRuleBox);
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeRuleBox(); else if (e.key === 'Enter') box.querySelector('[data-rule-select]').click(); });
    document.body.appendChild(box);
    ruleBox = box;
    if (start) input.value = start;
    light(); input.focus(); input.select();
  }


  // ---------------------------------------------------------------- 0.15 ORS4.34: tangent chains, loop edges, sharp edges
  /** The first pick of the selection: an edge or a face of the body as it is now, or null. */
  function chainSeed() {
    const dr = draftPicking();   // MW.1652: while a draft picks its edges, the chain carries on from the last one
    if (dr && named()) { const r = dr.edges?.at(-1), i = r ? findEdge(ST.regen.edges, r) : -1; return i < 0 ? null : { kind: 'edge', i }; }
    if (ST.mode !== 'model' || !named()) return null;
    const s = ST.multi.length ? ST.multi[0] : ST.pick;
    if (s?.kind === 'edge' && s.edge !== undefined) return { kind: 'edge', i: s.edge };
    if (s?.kind === 'face' && s.face !== undefined) return { kind: 'face', i: s.face };
    return null;
  }
  const regenBody = () => { const m = ST.regen.mesh; return { faces: ST.regen.faces, edges: ST.regen.edges, ...(m?.triFace ? { mesh: m, triFace: m.triFace } : {}) }; };
  /** Add what `found` (edge or face indices) names to the picks; nothing in the part changes. */
  function addPicks(kind, found, said) {
    const dr = draftPicking();
    if (dr) {   // MW.1652: into the step's own list
      const have = new Set((dr.edges || []).map((r) => findEdge(ST.regen.edges, r))), added = found.filter((i) => !have.has(i));
      if (added.length) commit(t('app.undo.add_face_edges'), () => { const g = P.featureById(ST.part, dr.id); g.edges.push(...added.map((i) => edgeRef(ST.regen.edges[i]))); });
      status(added.length ? t(said, { n: added.length }) : t('app.pick.chain_all'), true);
      return;
    }
    const picks = ST.multi.length ? [...ST.multi] : ST.pick ? [ST.pick] : [];
    const have = new Set(picks.filter((m) => m.kind === kind).map((m) => (kind === 'edge' ? m.edge : m.face)));
    const added = found.filter((i) => !have.has(i));
    ST.multi = [...picks, ...added.map((i) => (kind === 'edge' ? edgePick(i) : facePickAt(i))).filter(Boolean)];
    ST.pick = null; ST.view.setHighlight(null);
    showMarks(); ctx.renderProps();
    status(added.length ? t(said, { n: added.length }) : t('app.pick.chain_all'));
  }
  /** A tangent chain from the picked edge (the edges that carry on without a corner) or the picked face (the faces that run on smoothly). */
  function selectTangent() {
    const seed = chainSeed();
    if (!seed) { status(t('app.pick.chain_need')); return; }
    const body = regenBody(), hidden = hiddenGeometry(ST.part, ST.regen);
    if (seed.kind === 'edge') {
      const found = tangentEdges(body, seed.i).filter((i) => !hidden?.edges.has(i));
      if (found.length < 2) { status(t('app.pick.chain_none')); return; }
      addPicks('edge', found, 'app.pick.chain_edges');
    } else {
      const found = tangentFaces(body, seed.i);
      if (found.length < 2) { status(t('app.pick.chain_none')); return; }
      addPicks('face', found, 'app.pick.chain_faces');
    }
  }
  /** The edges of the loop the picked edge is on (its flat face's border, or one of its holes). */
  function selectLoop() {
    const seed = chainSeed();
    if (!seed || seed.kind !== 'edge') { status(t('app.pick.loop_need')); return; }
    const found = loopEdges(regenBody(), seed.i);
    if (found.length < 2) { status(t('app.pick.loop_none')); return; }
    addPicks('edge', found, 'app.pick.loop_added');
  }
  /** The rule box opened on "edges where sharp > 30": type the angle, see the edges light up, Select. */
  function selectSharp() { selectByRule('edges where sharp > 30'); }
  /** The commands' buttons follow the pick. */
  function syncChain() {
    const seed = ST.ws === ctx.DESIGN ? chainSeed() : null;
    for (const [cmd, ok, why] of [['select-tangent', !!seed, 'app.pick.chain_need'], ['select-loop', seed?.kind === 'edge', 'app.pick.loop_need']]) {
      for (const b of ctx.ui.tools.querySelectorAll(`[data-cmd="${cmd}"]`)) { b.disabled = !ok; if (ok) b.removeAttribute('title'); else b.setAttribute('title', t(why)); }
    }
  }

  return { isFlatFace, edgeHover, edgePick, facePickAt, showMarks, refFeature, startPick, endPick, pickRef, pickFromSet, selectParallel, syncParallel, selectByRule, selectTangent, selectLoop, selectSharp, syncChain };
}
