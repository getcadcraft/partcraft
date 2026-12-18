/* SPDX-License-Identifier: Apache-2.0 */
/**
 * pick-ui.js: partcraft.js's 9 bindings for this topic, moved out of init() unchanged (0.10 PERF.71, code-mains-10; no behaviour change).
 * mountPick(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { faceRefAt } from './kernel.js';
import { MERGE_TYPES } from './directface.js';   // 0.16 MW.921
import { CUTPICK } from './splitface.js';   // 0.15 MW.820
import { WALLPICK, defaultWall } from './shell-walls.js';   // 0.15 MW.894
import * as V from './vec.js';
import { edgeRef, faceRef, findEdge, findFace } from './brep.js';
import { resizeholeStart } from './resizehole.js';   // 0.15 MW.811
import * as P from './part.js';
import { t } from './i18n.js';
import { parallelEdges, bodyEdges } from './select-parallel.js';   // 0.14 MW.120
import { faceEdges, faceClick } from './face-edges.js';   // MW.653
import { edgeprofilePreview } from './edgeprofile-ui.js';   // 0.15 MW.335
import { cornerPoints, cornerNear, cornerRef, findCornerPoint, cornerShape } from './corner-cut.js';   // MW.769
import { hiddenGeometry } from './bodies.js';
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
    return f && ['lpattern', 'cpattern', 'mirror'].includes(f.type) ? f : null;
  }

  // ---------------------------------------------------------------- picking references (fillet / chamfer / shell)
  /** Show the part as it is before the feature, so its edges or faces can be clicked on and off. */
  function startPick(id) {
    const f = P.featureById(ST.part, id);
    if (!f || !ctx.PICKERS.has(f.type) || notInDesign()) return;
    CUTPICK.id = null; WALLPICK.id = null;
    if (!ST.useExact && !(ctx.PICK_ON_MESH.has(f.type) && named())) { status(exactWhy(t('kernel.what.pick'), exact.state === 'loading' ? t('app.pick.needs_exact_loading') : t('app.pick.needs_exact_off'))); return; }
    if (ST.mode === 'sketch') ctx.exitSketch();
    ST.mode = 'pick'; ST.editing = id; ST.sel = { kind: 'feature', id };
    ST.pick = null; ST.multi = []; ST.view.setHighlight(null);
    rebuild(); renderAll();
    status(f.type === 'edgeprofile' ? t('edgeprofile.ui.pick_start', { name: f.name }) : f.type === 'thread' ? t('thread.ui.pick_start', { name: f.name }) : f.type === 'draft' ? t('app.pick.start_draft', { name: f.name }) : f.type === 'shell' ? t('app.pick.start_shell', { name: f.name }) : f.type === 'defeature' ? t('app.pick.start_defeature', { name: f.name }) : f.type === 'cornerrelief' ? t('app.pick.start_corner', { name: f.name }) : f.type === 'knurl' ? t('knurl.ui.pick_start', { name: f.name }) : f.type === 'emboss' ? t('emboss.ui.pick_start', { name: f.name }) : f.type === 'splitface' ? t('splitface.ui.pick_start', { name: f.name }) : f.type === 'scaleface' ? t('scaleface.ui.pick_start', { name: f.name }) : f.type === 'moveface' ? t('moveface.ui.pick_start', { name: f.name }) : f.type === 'resizehole' ? t('resizehole.ui.pick_start', { name: f.name }) : f.type === 'offsetface' ? t('offsetface.ui.pick_start', { name: f.name }) : f.type === 'mergefaces' ? t('mergefaces.ui.pick_start', { name: f.name }) : isCornerCut(f) ? t('app.pick.start_corners', { name: f.name }) : t('app.pick.start_edges', { name: f.name }), true);
    focusStage();
  }
  function endPick() {
    if (ST.mode !== 'pick') return;
    CUTPICK.id = null; WALLPICK.id = null;
    const id = ST.editing;
    ST.mode = 'model'; ST.editing = null;
    ST.sel = id && P.featureById(ST.part, id) ? { kind: 'feature', id } : null;
    ST.view.setHover(null);
    rebuild(); renderAll(); status('');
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

  function pickRef(h, ev) {
    const f = P.featureById(ST.part, ST.editing);
    if (!f || !named()) return;
    if (isCornerCut(f)) { pickCorner(f, ev); return; }
    if (f.type === 'fillet' && Array.isArray(f.full)) {   // MW.891: a Full round takes faces
      if (!h || h.kind !== 'face' || h.face === undefined) { status(t('app.pick.click_face'), true); return; }
      const fc = ST.regen.faces[h.face];
      if (!fc?.name) { status(t('app.pick.face_unnamed'), true); return; }
      const i = f.full.findIndex((r) => findFace(ST.regen.faces, r) === h.face);
      commit(i >= 0 ? t('app.undo.drop_face') : t('app.undo.add_face'), () => { const g = P.featureById(ST.part, f.id); if (i >= 0) g.full.splice(i, 1); else g.full.push(faceRef(fc)); });
      status(t('app.pick.faces_open', { name: f.name, n: P.featureById(ST.part, f.id).full.length }), true);
      return;
    }
    if ((f.type === 'fillet' || f.type === 'chamfer' || f.type === 'edgeprofile') && h?.kind === 'face' && h.face !== undefined && (ev?.altKey || faceClick.on)) { pickFaceEdges(f, h); return; }   // MW.653
    if (ctx.FACE_PICKERS.has(f.type)) {
      if (!h || h.kind !== 'face' || h.face === undefined) { status(t('app.pick.click_face'), true); return; }
      const fc = ST.regen.faces[h.face];
      if (!fc?.name) { status(t('app.pick.face_unnamed'), true); return; }
      if (f.type === 'thread' && fc.type !== 'cylinder') { status(t('thread.ui.pick_round'), true); return; }
      if (f.type === 'scaleface' && fc.type !== 'plane') { status(t('scaleface.err.not_flat', { face: fc.name }), true); return; }   // 0.14 MW.400
      if (f.type === 'moveface' && fc.type !== 'plane') { status(t('moveface.err.not_flat', { face: fc.name }), true); return; }   // 0.15 MW.790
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
      if ((f.type === 'offsetface' && fc.type !== 'plane') || (f.type === 'mergefaces' && !MERGE_TYPES.has(fc.type))) { status(t(f.type + '.err.not_flat', { face: fc.name }), true); return; }   // 0.15 ORS4.27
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
      commit(i >= 0 ? t('app.undo.drop_face') : t('app.undo.add_face'), () => { const g = P.featureById(ST.part, f.id); if (i >= 0) g.faces.splice(i, 1); else { if (g.type === 'scaleface' || g.type === 'moveface') g.faces.length = 0; if (g.type === 'resizehole') { g.faces.length = 0; Object.assign(g, resizeholeStart(fc)); } g.faces.push(faceRef(fc)); if (g.type === 'shell' && g.walls) { g.walls = g.walls.filter((r) => findFace(ST.regen.faces, r) !== h.face); if (!g.walls.length) delete g.walls; } if (g.type === 'emboss' && g.faces.length === 1) g.method = fc.type === 'plane' ? 'project' : 'wrap'; if (g.type === 'emboss' && g.faces.length === 1 && fc.type === 'other' && h.point) g.spot = h.point.map((x) => +x.toFixed(6)); } });   // 0.13 ORS4.26: the first face says flat or round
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
    const faceTool = ctx.FACE_PICKERS.has(f.type);
    if (f.type === 'scaleface' || f.type === 'moveface' || f.type === 'resizehole' || f.type === 'thread' || isCornerCut(f)) { status(t('mw379.status.tool_no', { name: f.name }), true); return 0; }   // those take one face of a kind: click it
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
    if (ST.mode !== 'model' || !named()) return null;
    const s = ST.multi.length ? ST.multi[0] : ST.pick;
    if (s?.kind === 'edge' && s.edge !== undefined) return { kind: 'edge', i: s.edge };
    if (s?.kind === 'face' && s.face !== undefined) return { kind: 'face', i: s.face };
    return null;
  }
  const regenBody = () => { const m = ST.regen.mesh; return { faces: ST.regen.faces, edges: ST.regen.edges, ...(m?.triFace ? { mesh: m, triFace: m.triFace } : {}) }; };
  /** Add what `found` (edge or face indices) names to the picks; nothing in the part changes. */
  function addPicks(kind, found, said) {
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
