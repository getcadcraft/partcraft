#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-mw1753.mjs — 0.16 MW.1753 at /lab/partcraft: triangular holding tabs, moves kept above the clamps and an Adaptive
 * that goes down in a drilled hole.
 *   tools/gpu-remote/run.sh --session mw1753 --lab -- tools/partcraft-test/browser-cam-mw1753.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev/addon-features.js
// gpu-with: public_html/assets/apps/partcraft/dev/addons/addon-bodies.js
// gpu-with: public_html/assets/apps/partcraft/dev/addons/addon-data.js
// gpu-with: public_html/assets/apps/partcraft/dev/analysis-point.js
// gpu-with: public_html/assets/apps/partcraft/dev/analysis-symmetry.js
// gpu-with: public_html/assets/apps/partcraft/dev/ask-pins.js
// gpu-with: public_html/assets/apps/partcraft/dev/asm-config-read.js
// gpu-with: public_html/assets/apps/partcraft/dev/asm-out.js
// gpu-with: public_html/assets/apps/partcraft/dev/asm-parts-list.js
// gpu-with: public_html/assets/apps/partcraft/dev/asm-sub-read.js
// gpu-with: public_html/assets/apps/partcraft/dev/attachments.js
// gpu-with: public_html/assets/apps/partcraft/dev/boardpanel.js
// gpu-with: public_html/assets/apps/partcraft/dev/bodies.js
// gpu-with: public_html/assets/apps/partcraft/dev/body-material.js
// gpu-with: public_html/assets/apps/partcraft/dev/body-shells.js
// gpu-with: public_html/assets/apps/partcraft/dev/bom.js
// gpu-with: public_html/assets/apps/partcraft/dev/boundaryfill.js
// gpu-with: public_html/assets/apps/partcraft/dev/boxlid-caps.js
// gpu-with: public_html/assets/apps/partcraft/dev/boxlid-cells.js
// gpu-with: public_html/assets/apps/partcraft/dev/boxlid-closures.js
// gpu-with: public_html/assets/apps/partcraft/dev/boxlid-screw.js
// gpu-with: public_html/assets/apps/partcraft/dev/boxlid.js
// gpu-with: public_html/assets/apps/partcraft/dev/build-when.js
// gpu-with: public_html/assets/apps/partcraft/dev/bvh.js
// gpu-with: public_html/assets/apps/partcraft/dev/cable-parts.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-2d.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-adaptive.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-blend.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-bore.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-copy-ui.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-copy.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-cycle.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-finish.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-finished.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-fixes-ui.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-fixes.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-fixtures.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-fmt.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-helix.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-hold.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-holder.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-holeops.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-holes.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-kin.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-lead.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-machcheck.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-machines.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-machlib.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-machview.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-materials-ui.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-materials.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-multiaxis.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-offset.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-order.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-origins.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-paths.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-pattern.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-post-editor.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-post.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-postdef.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-posts-builtin.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-probe.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-relief.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-rough3d.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-setup-sheet.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-sheets-ui.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-sheets.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-sim.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-simwin.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-tabs.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-tap.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-tools.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-turn-words.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-turn.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam-worker.js
// gpu-with: public_html/assets/apps/partcraft/dev/cam.js
// gpu-with: public_html/assets/apps/partcraft/dev/cellgrid.js
// gpu-with: public_html/assets/apps/partcraft/dev/code-template.js
// gpu-with: public_html/assets/apps/partcraft/dev/config-rules.js
// gpu-with: public_html/assets/apps/partcraft/dev/configs.js
// gpu-with: public_html/assets/apps/partcraft/dev/connectors.js
// gpu-with: public_html/assets/apps/partcraft/dev/corner-relief.js
// gpu-with: public_html/assets/apps/partcraft/dev/cutter.js
// gpu-with: public_html/assets/apps/partcraft/dev/decals-pc.js
// gpu-with: public_html/assets/apps/partcraft/dev/defeature-model.js
// gpu-with: public_html/assets/apps/partcraft/dev/deform-body.js
// gpu-with: public_html/assets/apps/partcraft/dev/deleted-items.js
// gpu-with: public_html/assets/apps/partcraft/dev/design-features.js
// gpu-with: public_html/assets/apps/partcraft/dev/dim-figures.js
// gpu-with: public_html/assets/apps/partcraft/dev/directface.js
// gpu-with: public_html/assets/apps/partcraft/dev/display-units.js
// gpu-with: public_html/assets/apps/partcraft/dev/dome.js
// gpu-with: public_html/assets/apps/partcraft/dev/draftkit/expr.js
// gpu-with: public_html/assets/apps/partcraft/dev/draftkit/i18n.js
// gpu-with: public_html/assets/apps/partcraft/dev/draftkit/tables.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-anchors.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-bolt-circle.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-border.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-color.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-config-table.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-cut.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-dim-store.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-favorites.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-items.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-model.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-papers.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-shapes2d.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-status.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-tangent.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-units.js
// gpu-with: public_html/assets/apps/partcraft/dev/edgeprofile.js
// gpu-with: public_html/assets/apps/partcraft/dev/emboss.js
// gpu-with: public_html/assets/apps/partcraft/dev/engineer-adapter.js
// gpu-with: public_html/assets/apps/partcraft/dev/engineer/contract.js
// gpu-with: public_html/assets/apps/partcraft/dev/engineer/generated.js
// gpu-with: public_html/assets/apps/partcraft/dev/engineer/host.js
// gpu-with: public_html/assets/apps/partcraft/dev/engineer/messages.js
// gpu-with: public_html/assets/apps/partcraft/dev/engineer/notice.js
// gpu-with: public_html/assets/apps/partcraft/dev/expect.js
// gpu-with: public_html/assets/apps/partcraft/dev/export-on-save.js
// gpu-with: public_html/assets/apps/partcraft/dev/expr.js
// gpu-with: public_html/assets/apps/partcraft/dev/face-colors.js
// gpu-with: public_html/assets/apps/partcraft/dev/faces.js
// gpu-with: public_html/assets/apps/partcraft/dev/fanplate.js
// gpu-with: public_html/assets/apps/partcraft/dev/fastener-check.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/bake.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/contour.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/detmath.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/export.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/field.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/grid.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/index.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/lattice.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/measure.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/mesh-sdf.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/mfg.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/parallel.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/process.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/vdb.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/voxels.js
// gpu-with: public_html/assets/apps/partcraft/dev/field/zip.js
// gpu-with: public_html/assets/apps/partcraft/dev/filament-keep.js
// gpu-with: public_html/assets/apps/partcraft/dev/fill-surfaces.js
// gpu-with: public_html/assets/apps/partcraft/dev/font.js
// gpu-with: public_html/assets/apps/partcraft/dev/form-brep.js
// gpu-with: public_html/assets/apps/partcraft/dev/form.js
// gpu-with: public_html/assets/apps/partcraft/dev/gdt.js
// gpu-with: public_html/assets/apps/partcraft/dev/gear-math.js
// gpu-with: public_html/assets/apps/partcraft/dev/gear.js
// gpu-with: public_html/assets/apps/partcraft/dev/generated.js
// gpu-with: public_html/assets/apps/partcraft/dev/geom-vec.js
// gpu-with: public_html/assets/apps/partcraft/dev/gordon.js
// gpu-with: public_html/assets/apps/partcraft/dev/hardware.js
// gpu-with: public_html/assets/apps/partcraft/dev/helix.js
// gpu-with: public_html/assets/apps/partcraft/dev/hex-version.js
// gpu-with: public_html/assets/apps/partcraft/dev/history-folders.js
// gpu-with: public_html/assets/apps/partcraft/dev/history-imported.js
// gpu-with: public_html/assets/apps/partcraft/dev/history/chunks.js
// gpu-with: public_html/assets/apps/partcraft/dev/history/history.js
// gpu-with: public_html/assets/apps/partcraft/dev/history/ids.js
// gpu-with: public_html/assets/apps/partcraft/dev/history/ifc-journal.js
// gpu-with: public_html/assets/apps/partcraft/dev/history/index.js
// gpu-with: public_html/assets/apps/partcraft/dev/history/journal.js
// gpu-with: public_html/assets/apps/partcraft/dev/hole-far.js
// gpu-with: public_html/assets/apps/partcraft/dev/hole-shape.js
// gpu-with: public_html/assets/apps/partcraft/dev/i18n.js
// gpu-with: public_html/assets/apps/partcraft/dev/kerfbend.js
// gpu-with: public_html/assets/apps/partcraft/dev/knurl.js
// gpu-with: public_html/assets/apps/partcraft/dev/lang/en.json
// gpu-with: public_html/assets/apps/partcraft/dev/laser/laser-controllers.js
// gpu-with: public_html/assets/apps/partcraft/dev/laser/laser-geom.js
// gpu-with: public_html/assets/apps/partcraft/dev/laser/laser-image.js
// gpu-with: public_html/assets/apps/partcraft/dev/laser/laser-model.js
// gpu-with: public_html/assets/apps/partcraft/dev/laser/laser-vartext.js
// gpu-with: public_html/assets/apps/partcraft/dev/lineage.js
// gpu-with: public_html/assets/apps/partcraft/dev/lipgroove.js
// gpu-with: public_html/assets/apps/partcraft/dev/make-rules.js
// gpu-with: public_html/assets/apps/partcraft/dev/mate-read.js
// gpu-with: public_html/assets/apps/partcraft/dev/materials.js
// gpu-with: public_html/assets/apps/partcraft/dev/meshfaces.js
// gpu-with: public_html/assets/apps/partcraft/dev/meshimport.js
// gpu-with: public_html/assets/apps/partcraft/dev/moveface.js
// gpu-with: public_html/assets/apps/partcraft/dev/named-selections.js
// gpu-with: public_html/assets/apps/partcraft/dev/named-spots.js
// gpu-with: public_html/assets/apps/partcraft/dev/named-views.js
// gpu-with: public_html/assets/apps/partcraft/dev/nest/nest-stock.js
// gpu-with: public_html/assets/apps/partcraft/dev/nest/nest.js
// gpu-with: public_html/assets/apps/partcraft/dev/nfc-pocket.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/analytic.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/basis.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/construct.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/continuity.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/curve.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/fit.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/match.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/surface.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/trim.js
// gpu-with: public_html/assets/apps/partcraft/dev/nurbs/vec.js
// gpu-with: public_html/assets/apps/partcraft/dev/open-levels.js
// gpu-with: public_html/assets/apps/partcraft/dev/open-report.js
// gpu-with: public_html/assets/apps/partcraft/dev/openbox.js
// gpu-with: public_html/assets/apps/partcraft/dev/outlines.js
// gpu-with: public_html/assets/apps/partcraft/dev/own-materials.js
// gpu-with: public_html/assets/apps/partcraft/dev/param-sweep-keep.js
// gpu-with: public_html/assets/apps/partcraft/dev/params-groups.js
// gpu-with: public_html/assets/apps/partcraft/dev/params-part.js
// gpu-with: public_html/assets/apps/partcraft/dev/params.js
// gpu-with: public_html/assets/apps/partcraft/dev/part-annotations.js
// gpu-with: public_html/assets/apps/partcraft/dev/part-checks.js
// gpu-with: public_html/assets/apps/partcraft/dev/part-dimensions.js
// gpu-with: public_html/assets/apps/partcraft/dev/part-notes.js
// gpu-with: public_html/assets/apps/partcraft/dev/part-pmi.js
// gpu-with: public_html/assets/apps/partcraft/dev/part-props.js
// gpu-with: public_html/assets/apps/partcraft/dev/part.js
// gpu-with: public_html/assets/apps/partcraft/dev/partlink/index.js
// gpu-with: public_html/assets/apps/partcraft/dev/path-joined.js
// gpu-with: public_html/assets/apps/partcraft/dev/pattern-extent.js
// gpu-with: public_html/assets/apps/partcraft/dev/pattern-points.js
// gpu-with: public_html/assets/apps/partcraft/dev/pattern-skip.js
// gpu-with: public_html/assets/apps/partcraft/dev/pattern-values.js
// gpu-with: public_html/assets/apps/partcraft/dev/picture-params.js
// gpu-with: public_html/assets/apps/partcraft/dev/print-geom.js
// gpu-with: public_html/assets/apps/partcraft/dev/print-layers.js
// gpu-with: public_html/assets/apps/partcraft/dev/print-lists.js
// gpu-with: public_html/assets/apps/partcraft/dev/print-walls.js
// gpu-with: public_html/assets/apps/partcraft/dev/print3d.js
// gpu-with: public_html/assets/apps/partcraft/dev/pulley.js
// gpu-with: public_html/assets/apps/partcraft/dev/qr-encode.js
// gpu-with: public_html/assets/apps/partcraft/dev/qrcode.js
// gpu-with: public_html/assets/apps/partcraft/dev/refimport.js
// gpu-with: public_html/assets/apps/partcraft/dev/refpic-file.js
// gpu-with: public_html/assets/apps/partcraft/dev/refpic.js
// gpu-with: public_html/assets/apps/partcraft/dev/report/pdf-font.js
// gpu-with: public_html/assets/apps/partcraft/dev/resizehole.js
// gpu-with: public_html/assets/apps/partcraft/dev/revolve-end.js
// gpu-with: public_html/assets/apps/partcraft/dev/rib.js
// gpu-with: public_html/assets/apps/partcraft/dev/rivet-nut.js
// gpu-with: public_html/assets/apps/partcraft/dev/scaleface.js
// gpu-with: public_html/assets/apps/partcraft/dev/screw-sizes.js
// gpu-with: public_html/assets/apps/partcraft/dev/script-components.js
// gpu-with: public_html/assets/apps/partcraft/dev/script-feature.js
// gpu-with: public_html/assets/apps/partcraft/dev/seatpad.js
// gpu-with: public_html/assets/apps/partcraft/dev/shape.js
// gpu-with: public_html/assets/apps/partcraft/dev/shapes/parts.js
// gpu-with: public_html/assets/apps/partcraft/dev/shapes/sections.js
// gpu-with: public_html/assets/apps/partcraft/dev/sheet-form.js
// gpu-with: public_html/assets/apps/partcraft/dev/sheet-limits.js
// gpu-with: public_html/assets/apps/partcraft/dev/sheetmetal.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-blend.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-block.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-color.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-curves.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-grid.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-link.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-spline.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-svg.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-text-stencil.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch-text.js
// gpu-with: public_html/assets/apps/partcraft/dev/sketch.js
// gpu-with: public_html/assets/apps/partcraft/dev/slot-frame.js
// gpu-with: public_html/assets/apps/partcraft/dev/slotted.js
// gpu-with: public_html/assets/apps/partcraft/dev/solver.js
// gpu-with: public_html/assets/apps/partcraft/dev/splitface.js
// gpu-with: public_html/assets/apps/partcraft/dev/spring.js
// gpu-with: public_html/assets/apps/partcraft/dev/surface.js
// gpu-with: public_html/assets/apps/partcraft/dev/surfaces.js
// gpu-with: public_html/assets/apps/partcraft/dev/tab-slot.js
// gpu-with: public_html/assets/apps/partcraft/dev/text-font-cff.js
// gpu-with: public_html/assets/apps/partcraft/dev/text-font-file.js
// gpu-with: public_html/assets/apps/partcraft/dev/text-font.js
// gpu-with: public_html/assets/apps/partcraft/dev/thread-sizes.js
// gpu-with: public_html/assets/apps/partcraft/dev/threads.js
// gpu-with: public_html/assets/apps/partcraft/dev/topo-refs.js
// gpu-with: public_html/assets/apps/partcraft/dev/tree-match.js
// gpu-with: public_html/assets/apps/partcraft/dev/tube-profile.js
// gpu-with: public_html/assets/apps/partcraft/dev/vec.js
// gpu-with: public_html/assets/apps/partcraft/dev/viewcube.js
// gpu-with: public_html/assets/apps/partcraft/dev/wall-rule.js
// gpu-with: public_html/assets/apps/partcraft/dev/wallmount.js
// gpu-with: public_html/assets/apps/partcraft/dev/web-page-keep.js
// gpu-with: public_html/assets/apps/partcraft/dev/weldment.js
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;

export async function run(h) {
  const { page, ok, pc, built, tool, shot } = h;
  await import('./fixtures.mjs');
  const S = await import(DEV + 'sketch.js'), P = await import(DEV + 'part.js');
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const study = () => pc(() => window.partcraft.part.studies.manufacture);
  const tab = async (name) => { await page.click(`[data-mtab="${name}"]`); await page.waitForTimeout(150); };
  const idle = async () => {
    await page.waitForTimeout(700);
    await tab('ops');
    await page.waitForFunction(() => !!document.querySelector('[data-mgouges]') && !/Generating/.test(document.querySelector('[data-mprogram]')?.textContent || ''), null, { timeout: 90000 });
    await page.waitForTimeout(200);
  };
  const open = async (json, name) => {
    await choose('design');
    await pc(([t, f]) => window.partcraft.openText(t, f), [json, name]);
    await built();
    await choose('manufacture');
  };
  const selectOp = async (i) => { await tab('ops'); await page.locator('[data-mop]').nth(i).click(); await page.waitForTimeout(250); };
  const warnings = () => page.evaluate(() => [...document.querySelectorAll('.pc-msg.is-warn, .pc-msg.is-error')].map((e) => e.textContent).join(' | '));
  /** The panel words follow the worker, which is slow on a loaded server: wait for them. */
  const says = (re) => page.waitForFunction((src) => [...document.querySelectorAll('.pc-msg.is-warn, .pc-msg.is-error')].some((e) => new RegExp(src).test(e.textContent)), re.source, { timeout: 60000 }).then(() => true, () => false);
  const undo = async () => { await page.locator('[data-mtab="ops"]').focus(); await page.keyboard.press('Control+z'); await page.waitForTimeout(500); };
  /** Change the study as one edit: the floor or hole faces and the tools a case needs. */
  const prepare = (arg) => page.evaluate(async (a) => {
    const w = window.partcraft, B = await import('/assets/apps/partcraft/dev/brep.js'), C = await import('/assets/apps/partcraft/dev/cam.js');
    const s = JSON.parse(JSON.stringify(w.part.studies.manufacture)), rg = w.regen, m = C.machineModel(rg, s.setup);
    for (const t of a.tools || []) s.tools.push({ ...s.tools.find((x) => x.kind === t.from), id: t.id, number: t.number, d: t.d });
    for (const [i, what] of a.geo || []) {
      let faces = [];
      if (what === 'top') faces = [rg.faces.filter((f) => f.type === 'plane' && f.n[1] > 0.9).sort((p, q) => q.o[1] - p.o[1])[0]];
      else if (what === 'floor') faces = [rg.faces.find((f, k) => m.isFloor(m.faces[k]) && m.faces[k].o[2] < m.stock.max[2] - 3 && m.faces[k].o[2] > m.stock.max[2] - 12 && f.type === 'plane')];
      else faces = rg.faces.filter((f, k) => m.cylinderInfo(k)?.hole);
      s.ops[i].geo.faces = faces.map((f) => B.faceRef(f));
    }
    for (const [i, t] of a.opTools || []) s.ops[i].tool = t;
    if (a.fixture) { const o = m.origin; s.setup.fixtures = [{ kind: 'block', id: 'b1', name: 'Post', x: (m.stock.min[0] + m.stock.max[0]) / 2 + o[0], y: (m.stock.min[1] + m.stock.max[1]) / 2 + o[1], z: m.stock.max[2] + o[2], l: 8, w: 8, h: 40, turn: 0 }]; }
    w.host.setStudy('manufacture', s, 'prepare');
  }, arg);
  /** The toolpaths of the study as it stands, with what the checks read from them. */
  const program = () => page.evaluate(async () => {
    const w = window.partcraft, CP = await import('/assets/apps/partcraft/dev/cam-paths.js'), C = await import('/assets/apps/partcraft/dev/cam.js');
    const st = w.part.studies.manufacture, pr = CP.generateProgram(st, w.regen);
    const m = C.machineModel(w.regen, st.setup);
    return { floor: CP.clampFloor(st, pr.model) ?? null, top: pr.model.stock.max[2], holes: m.holes().map((x) => x.c), paths: pr.paths.map((p) => ({ error: p.error || null, warnings: p.warnings, info: { drilled: p.info?.drilled || 0 }, fixture: p.fixture?.status || null, moves: p.moves, segs: CP.segments([p]).map((s) => ({ k: s.k, a: s.a, b: s.b })) })) };
  });
  const make = (name, w, d, t, more) => {
    const part = P.newPart(name);
    const s = S.newSketch(); S.addRect(s, [0, 0], [w, d]);
    const f = P.addFeature(part, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: s });
    const e = P.addFeature(part, 'extrude', { sketch: f.id, op: 'add', end: 'blind', depth: t });
    const cut = (draw, depth) => { const sk = S.newSketch(); draw(sk); const g = P.addFeature(part, 'sketch', { plane: { kind: 'face', feature: e.id, face: 'end' }, sketch: sk }); P.addFeature(part, 'extrude', { sketch: g.id, op: 'cut', end: 'blind', depth }); };
    more?.(cut);
    return JSON.stringify(part);
  };

  await pc(() => window.partcraft.exactReady());

  console.log('\n== a. triangular tabs');
  await open(make('Plate', 80, 50, 10), 'Plate.partcraft.json');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  await tab('ops');
  await tool('manufacture-contour');
  await page.waitForFunction(() => window.partcraft.part.studies.manufacture.ops.length === 1);
  if (await page.$('[data-mpick][aria-pressed="true"]')) await page.click('[data-mpick]');
  await prepare({ geo: [[0, 'top']] });
  await selectOp(0);
  await page.fill('[data-mparam="tabs"]', '4'); await page.press('[data-mparam="tabs"]', 'Tab');
  await page.waitForTimeout(300);
  await page.fill('[data-mparam="tabHeight"]', '1.7'); await page.press('[data-mparam="tabHeight"]', 'Tab');   // no depth pass runs at the tab top itself
  await idle(); await selectOp(0);
  const box = await program();
  await page.selectOption('select[data-mparam="tabShape"]', 'triangle');
  await idle(); await selectOp(0);
  ok((await study()).ops[0].params.tabShape === 'triangle', 'Tab shape: Triangle is set from the panel');
  const tri = await program();
  const cut = (pr) => pr.paths[0].segs.filter((s) => s.k !== 'rapid');
  const bottom = Math.min(...cut(tri).map((s) => s.b[2])), tabTop = bottom + 1.7;
  const slopes = cut(tri).filter((s) => Math.abs(s.a[2] - s.b[2]) > 1e-6 && Math.max(s.a[2], s.b[2]) <= tabTop + 1e-9 && Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 1e-6);
  const level = cut(tri).filter((s) => Math.abs(s.a[2] - tabTop) < 1e-9 && Math.abs(s.b[2] - tabTop) < 1e-9);
  const heldLen = level.reduce((n, s) => n + Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]), 0);
  ok(!tri.paths[0].error && slopes.length >= 8 && Math.abs(heldLen - 4 * 6) < 0.05, `the path climbs and falls at each tab (${slopes.length} sloped moves); at the tab top Z ${tabTop.toFixed(3)} it stays one diameter each (${heldLen.toFixed(2)} mm for 4 tabs of a 6 mm cutter)`);
  const boxLevel = cut(box).filter((s) => Math.abs(s.a[2] - tabTop) < 1e-9 && Math.abs(s.b[2] - tabTop) < 1e-9).reduce((n, s) => n + Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]), 0);
  ok(Math.abs(boxLevel - 4 * 12) < 0.05 && !cut(box).some((s) => Math.abs(s.a[2] - s.b[2]) > 1e-6 && Math.max(s.a[2], s.b[2]) <= tabTop + 1e-9 && Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 1e-6), `the box shape before it holds ${boxLevel.toFixed(2)} mm flat with no slopes`);
  await tool('manufacture-simulate'); await idle();
  await page.focus('[data-mplay]'); await page.keyboard.press('End');
  await page.waitForSelector('[data-mfinished]', { state: 'visible' });
  await page.click('[data-mfinished]'); await page.waitForTimeout(500);
  const wedges = await pc(() => window.partcraft.view.overlays.get('manufacture-finished')?.children.filter((c) => c.userData.wedge).length || 0);
  ok(wedges === 4, 'the finished part shows 4 triangular bridges: ' + wedges);
  await shot('mw1753-tri-finished');
  await page.click('[data-mfinished]');
  // placed by hand
  await page.evaluate(() => { const w = window.partcraft, s = JSON.parse(JSON.stringify(w.part.studies.manufacture)); s.ops[0].params.tabAt = [[0, 0.12], [0, 0.62]]; w.host.setStudy('manufacture', s, 'tabs'); });
  await idle();
  const hand = await program();
  const handLevel = cut(hand).filter((s) => Math.abs(s.a[2] - tabTop) < 1e-9 && Math.abs(s.b[2] - tabTop) < 1e-9).reduce((n, s) => n + Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]), 0);
  ok(!hand.paths[0].error && Math.abs(handLevel - 2 * 6) < 0.05, 'two tabs placed by hand are triangles too: ' + handLevel.toFixed(2) + ' mm at the top ' + hand.paths[0].warnings.join(' '));
  await undo(); await undo(); await idle();
  ok(!('tabShape' in (await study()).ops[0].params), 'undo brings the box back');
  await selectOp(0);
  await page.selectOption('select[data-mparam="tabShape"]', 'triangle'); await idle();
  const saved = await pc(() => { const w = window.partcraft; return JSON.stringify(w.part); });
  const onDisk = JSON.parse(P.toJSON(JSON.parse(saved)));
  await open(JSON.stringify(onDisk), 'Plate saved.partcraft.json');
  ok((await study()).ops[0].params.tabShape === 'triangle' && onDisk.version === 258, `saved as version ${onDisk.version} and reopened with its triangle`);

  console.log('\n== b. moves above the clamps');
  await open(make('Two holes', 60, 40, 10, (c) => c((k) => { S.addCircle(k, [10, 20], 4); S.addCircle(k, [50, 20], 4); }, 10)), 'Holes.partcraft.json');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  await tab('ops');
  await tool('manufacture-drill');
  await page.waitForFunction(() => window.partcraft.part.studies.manufacture.ops.length === 1);
  if (await page.$('[data-mpick][aria-pressed="true"]')) await page.click('[data-mpick]');
  await prepare({ geo: [[0, 'holes']], fixture: true });
  await idle(); await selectOp(0);
  const off = await program();
  ok(off.paths[0].fixture === 'hit' && await says(/runs into Post/), 'without the switch the move between the holes runs into the post');
  await tab('setup');
  await page.click('[data-mclampclear]');
  await page.waitForSelector('[data-mclampheight]');
  const shown = Number(await page.getAttribute('[data-mclampheight]', 'data-mclampheight'));
  const note = await page.textContent('[data-mclampheight]');
  await shot('mw1753-clamp-setup');
  await idle(); await selectOp(0);
  const on = await program();
  const sideways = on.paths[0].segs.filter((s) => s.k === 'rapid' && Math.hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 1e-9);
  ok(Math.abs(shown - (on.top + 45)) < 1e-6 && Math.abs(on.floor - shown) < 1e-6, `the panel says ${shown} = the post top + 5: "${note.trim().slice(0, 80)}"`);
  ok(sideways.length > 0 && sideways.every((s) => Math.min(s.a[2], s.b[2]) >= shown - 1e-9) && on.paths[0].fixture === 'clear' && !/runs into/.test(await warnings()), `every sideways rapid (${sideways.length}) is at or above ${shown} and the warning is gone`);
  await tab('setup');
  await page.fill('[data-mclampmargin]', '8'); await page.press('[data-mclampmargin]', 'Tab'); await page.waitForTimeout(300);
  ok((await study()).setup.clampMargin === 8 && Number(await page.getAttribute('[data-mclampheight]', 'data-mclampheight')) === shown + 3, 'a typed margin of 8 raises it by 3');
  await undo(); await undo();
  ok(!('clampClear' in (await study()).setup), 'undo takes the switch off again');
  await page.evaluate(() => { const w = window.partcraft, s = JSON.parse(JSON.stringify(w.part.studies.manufacture)); s.setup.machine.kin = 'bc'; w.host.setStudy('manufacture', s, 'kin'); });
  await tab('setup');
  const refused = await page.$('[data-mclampoff]');
  if (refused) ok(await page.isDisabled('[data-mclampclear]'), 'a rotary setup shows the switch greyed, with the reason: ' + await page.textContent('[data-mclampoff]'));

  console.log('\n== c. down a drilled hole');
  const pocket = make('Pocket', 80, 60, 20, (c) => { c((k) => S.addRect(k, [10, 10], [70, 50]), 8); c((k) => S.addCircle(k, [40, 30], 6), 18); });
  await open(pocket, 'Pocket.partcraft.json');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  await tab('ops');
  await tool('manufacture-drill');
  await page.waitForFunction(() => window.partcraft.part.studies.manufacture.ops.length === 1);
  if (await page.$('[data-mpick][aria-pressed="true"]')) await page.click('[data-mpick]');
  await tool('manufacture-adaptive');
  await page.waitForFunction(() => window.partcraft.part.studies.manufacture.ops.length === 2);
  if (await page.$('[data-mpick][aria-pressed="true"]')) await page.click('[data-mpick]');
  await prepare({ tools: [{ from: 'drill', id: 'dr12', number: 81, d: 12 }, { from: 'drill', id: 'dr8', number: 82, d: 8 }, { from: 'flat', id: 't10', number: 83, d: 10 }], geo: [[0, 'holes'], [1, 'floor']], opTools: [[0, 'dr12'], [1, 't10']] });
  await idle(); await selectOp(1);
  await page.selectOption('select[data-mparam="entry"]', 'drilled');
  await idle(); await selectOp(1);
  ok((await study()).ops[1].params.entry === 'drilled' && !!(await page.$('[data-mdrillednote]')), 'Entry: Drilled hole is set from the panel, with its note');
  const pr = await program();
  const hole = pr.holes[0], ad = pr.paths[1];
  const down = ad.segs.filter((s) => s.k !== 'rapid' && s.b[2] < s.a[2] - 1e-9);
  const inHole = down.filter((s) => Math.hypot(s.a[0] - hole[0], s.a[1] - hole[1]) < 1e-6 && Math.hypot(s.b[0] - hole[0], s.b[1] - hole[1]) < 1e-6);
  ok(!ad.error && !ad.warnings.length && ad.info.drilled >= 2 && inHole.length === ad.info.drilled && !ad.moves.some((m, i) => m.k === 'arc' && Math.abs(m.p[2] - ad.moves[i - 1].p[2]) > 1e-9), `straight down in the hole at each of ${ad.info.drilled} levels, no helix ${ad.error || ad.warnings.join(' ')}`);
  ok(await page.evaluate((n) => [...document.querySelectorAll('.pc-dl dt')].some((d) => d.textContent === 'Entries down a drilled hole' && d.nextElementSibling.textContent === String(n)), ad.info.drilled), 'the panel says how many entries went down a hole: ' + ad.info.drilled);
  await shot('mw1753-drilled');
  const saved2 = JSON.parse(P.toJSON(JSON.parse(await pc(() => JSON.stringify(window.partcraft.part)))));
  await undo();
  ok(!('entry' in (await study()).ops[1].params), 'undo brings the helix back');
  await open(JSON.stringify(saved2), 'Pocket saved.partcraft.json');
  ok((await study()).ops[1].params.entry === 'drilled' && saved2.version === 258, 'saved and reopened with its drilled entry');
  await selectOp(0);
  await page.locator('select', { has: page.locator('option[value="dr8"]') }).first().selectOption('dr8');
  await idle(); await selectOp(1);
  const small = await program();
  ok(!small.paths[1].info.drilled && small.paths[1].moves.some((m, i) => m.k === 'arc' && Math.abs(m.p[2] - small.paths[1].moves[i - 1].p[2]) > 1e-9) && await says(/No drilled hole fits/), 'with an 8 mm drill the helix is used and the warning shows');
  await shot('mw1753-small-hole');

  const other = h.problems.filter((x) => !/status of 429/.test(x));
  ok(other.length === 0, 'no console errors' + (other.length ? ':\n    ' + other.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness({ ...cliArgs(), exact: false });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
