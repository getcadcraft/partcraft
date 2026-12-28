#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-cam-templates.mjs — 0.16 MW.1757 in headless Chromium, by clicks, in /lab. Part A (the flange): Face, Contour with tabs
 * and Drill saved as templates (the whole setup, one operation, two ticked); part B (a block of another size): applied, renamed,
 * exported, deleted, imported. Then the cycle time with acceleration: fields empty, filled, very high, cleared; the program text.
 *   tools/gpu-remote/run.sh --session mw1757 --lab -- tools/partcraft-test/browser-cam-templates.mjs
 */
// gpu-with: public_html/assets/apps/partcraft/dev/lang/en.json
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
// gpu-with: public_html/assets/apps/partcraft/dev/prop-codes.js
// gpu-with: public_html/assets/apps/partcraft/dev/part-units.js
// gpu-with: public_html/assets/apps/partcraft/dev/typed-size.js
// gpu-with: public_html/assets/apps/partcraft/dev/drawing-revtable.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function run(h) {
  const { page, ok, pc, built, tool, F } = h;
  const DEV = new URL('../../public_html/assets/apps/partcraft/dev/', import.meta.url).href;
  const P = await import(DEV + 'part.js');
  const choose = async (id) => { await page.selectOption('[data-workspace]', id); await page.waitForFunction((id) => window.partcraft.workspace === id, id); };
  const study = () => pc(() => window.partcraft.part.studies?.manufacture);
  const said = () => page.evaluate(() => document.body.innerText);
  const idle = () => page.waitForFunction(() => !!document.querySelector('[data-mtime]') && !/Generating/.test(document.querySelector('[data-mprogram]')?.textContent || ''), null, { timeout: 120000 });
  const setNum = async (sel, v) => { await page.fill(sel, String(v)); await page.press(sel, 'Tab'); await page.waitForTimeout(150); };
  const timeNow = async () => {
    await page.click('[data-mtab="ops"]'); await page.waitForTimeout(400); await idle();
    return page.evaluate(() => { const e = document.querySelector('[data-mtime]'); return { s: Number(e.dataset.mtime), plain: e.dataset.mtimeplain ? Number(e.dataset.mtimeplain) : null, text: e.textContent }; });
  };
  const openList = async () => { await page.click('[data-mtemplates] >> nth=0'); await page.waitForSelector('[data-mtpllist]'); };
  const names = () => page.$$eval('[data-mtpllist] option', (o) => o.map((x) => x.value));
  const closeList = () => page.click('[data-mtplclose]');
  const yes = () => page.click('dialog button[data-key="yes"]');
  const opNames = async () => ((await study())?.ops || []).map((o) => o.name);

  await h.ctx.addCookies([{ name: 'cc_lang', value: 'en', url: h.BASE }]);
  await pc(() => window.partcraft.exactReady());
  await pc((t) => window.partcraft.openText(t, 'Flange.partcraft.json'), JSON.stringify(F.flange().part));
  await built();
  await pc(() => { try { localStorage.removeItem('partcraft.camtemplates'); localStorage.removeItem('partcraft.cam.clip'); } catch { /* none */ } });

  console.log('\n== templates: part A, Face, Contour with tabs, Drill');
  await choose('manufacture');
  await page.click('[data-mnew]');
  await page.waitForFunction(() => !!window.partcraft.part.studies?.manufacture);
  await page.click('[data-mtab="ops"]');
  await tool('manufacture-face');
  await page.waitForSelector('[data-mop]');
  // the picks go in through the study, from the built part's own faces (clicking them is covered by browser-cam-machines)
  for (const type of ['contour', 'drill']) {
    await tool('manufacture-' + type);
    await page.waitForFunction((t) => window.partcraft.part.studies.manufacture.ops.some((o) => o.type === t), type);
    await page.keyboard.press('Escape');
  }
  await page.evaluate(() => {
    const pcw = window.partcraft, s = JSON.parse(JSON.stringify(pcw.part.studies.manufacture)), rg = pcw.regen;
    const ref = (f) => ({ name: f.name, at: f.at });
    s.ops[1].geo = { faces: [ref(rg.faces.find((f) => f.name === 'f2.side:l17'))], edges: [] };
    s.ops[1].params.tabs = 3;
    s.ops[2].geo = { faces: rg.faces.filter((f) => /^f4\.wall/.test(f.name)).map(ref), edges: [] };
    pcw.host.setStudy('manufacture', s, 'picks');
  });
  await page.click('[data-mtab="setup"]'); await page.click('[data-mtab="ops"]');
  let st = await study();
  ok(st.ops.map((o) => o.type).join() === 'face,contour,drill' && st.ops[1].params.tabs === 3 && st.ops[1].geo.faces.length === 1 && st.ops[2].geo.faces.length === 8, `part A: face, contour with 3 tabs, drill in 8 holes (${st.ops[2].geo.faces.length})`);

  console.log('\n== templates: save the setup, one operation, two ticked');
  await page.click('[data-mtab="setup"]');
  await setNum('.pc-props label:text-is("Tool change (s)") + input', 22);
  await page.click('[data-mtab="ops"]');
  const save = async (what, name, ticks = null) => {
    await page.click('[data-mtplsaveas] >> nth=0');
    if (what) await page.check(`[data-mtplwhat="${what}"]`);
    if (ticks) for (const [i, on] of ticks.entries()) await page.locator('[data-mtpltick]').nth(i).setChecked(on);
    await page.fill('[data-mtplname]', name);
    await page.click('[data-mtplsave]');
  };
  await save('all', 'Plate');
  await page.waitForSelector('[data-mtplbox]', { state: 'detached' });
  await page.click(`[data-mop="${st.ops[1].id}"]`);
  await save('op', 'Just contour');
  await save('some', 'Two', [true, false, true]);
  await openList();
  ok((await names()).join() === 'Plate,Just contour,Two', 'three templates are listed: ' + (await names()).join());
  await closeList();
  // the same name asks first
  await save('all', 'plate');
  await page.waitForSelector('dialog button[data-key="cancel"]');
  await page.click('dialog button[data-key="cancel"]');
  await page.click('[data-mtplcancel]');
  await openList();
  ok((await names()).length === 3, 'a taken name asks, and Cancel keeps the old one');
  await closeList();

  console.log('\n== templates: part B (a block of another size), Apply the setup');
  const block = P.newPart('Block');
  const sk = P.addFeature(block, 'sketch', { plane: { kind: 'base', name: 'top' }, sketch: F.blockSketch(140, 80).sk });
  P.addFeature(block, 'extrude', { sketch: sk.id, depth: 25 });
  const openB = async (name) => {
    if (await pc(() => window.partcraft.workspace !== 'design')) await choose('design');
    await pc((t) => window.partcraft.openText(t.text, t.name), { text: JSON.stringify({ ...block, name }), name: name + '.partcraft.json' });
    await built();
    await choose('manufacture');
  };
  await openB('Block');
  ok(!(await study()) && !!(await page.$('[data-mtemplates]')), 'part B has no setup yet, and Templates is offered');
  await openList();
  await page.selectOption('[data-mtpllist]', 'Plate');
  ok(/Whole setup, 3 operations/.test(await page.textContent('[data-mtplabout]')), 'the box says what Plate holds: ' + (await page.textContent('[data-mtplabout]')));
  await page.click('[data-mtplapply]');
  await page.waitForFunction(() => window.partcraft.part.studies?.manufacture?.ops.length === 3);
  st = await study();
  ok(st.ops.map((o) => o.type).join() === 'face,contour,drill' && st.ops[1].params.tabs === 3 && st.setup.machine.toolChange === 22 && !st.ops[1].geo.faces.length && !st.ops[2].geo.faces.length, 'three operations and the setup arrive, with no picks');
  ok(st.ops.every((o) => st.tools.some((x) => x.id === o.tool)), 'each operation has its tool');
  await page.click('[data-mtab="ops"]');
  await idle();
  const line = await said();
  console.log('    line: ' + (line.match(/Applied template[^\n]*/) || [''])[0]);
  ok(/Applied template "Plate"/.test(line) && /contour 1, Drill 1/.test(line) && /Typed heights and depths are kept/.test(line), 'the result line names Contour and Drill and says typed heights are kept');
  const flags = await page.$$eval('[data-mop]', (els) => els.map((e) => e.textContent));
  ok(/\d+ moves|note/.test(flags[0]) && !/error/i.test(flags[0]), 'Face is generated at once: ' + flags.join(' | '));
  await h.shot?.('templates-applied');

  console.log('\n== templates: one operation and two ticked, on part B');
  await openB('Block2');
  await openList(); await page.selectOption('[data-mtpllist]', 'Just contour'); await page.click('[data-mtplapply]');
  await page.waitForFunction(() => window.partcraft.part.studies?.manufacture?.ops.length === 1);
  ok((await opNames()).join() === '2D contour 1' && (await study()).setup.machine.toolChange !== 22, 'one operation arrives, the setup is left alone');
  await openList(); await page.selectOption('[data-mtpllist]', 'Two'); await page.click('[data-mtplapply]');
  await page.waitForFunction(() => window.partcraft.part.studies.manufacture.ops.length === 3);
  ok((await opNames()).join() === '2D contour 1,Face 1,Drill 1', 'the two ticked ones arrive after the selected one: ' + (await opNames()).join());

  console.log('\n== templates: rename, export, delete, import');
  await openList();
  await page.selectOption('[data-mtpllist]', 'Plate');
  await page.click('[data-mtplrename]');
  await page.fill('[data-mtplrenamename]', 'Plate 2');
  await page.click('[data-mtplrenameok]');
  ok((await names()).includes('Plate 2') && !(await names()).includes('Plate'), 'renamed: ' + (await names()).join());
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-mtplexport]')]);
  const file = path.join(h.OUT, 'plate-template.json'); await dl.saveAs(file);
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok(j.format === 'partcraft-cam-template' && j.name === 'Plate 2' && j.packet.ops.length === 3, 'exported as a file');
  await page.click('[data-mtpldelete]');
  await yes();
  await page.waitForFunction(() => document.querySelectorAll('[data-mtpllist] option').length === 2);
  ok(!(await names()).includes('Plate 2'), 'deleted');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-mtplimport]')]);
  await fc.setFiles(file);
  await page.waitForFunction(() => document.querySelectorAll('[data-mtpllist] option').length === 3);
  ok((await names()).includes('Plate 2'), 'the template is back from the file');
  await h.shot?.('templates-list');
  await closeList();

  console.log('\n== time: a long straight face pass on part B');
  await openB('Block3');
  await openList(); await page.selectOption('[data-mtpllist]', 'Plate 2'); await page.click('[data-mtplapply]');
  await page.waitForFunction(() => window.partcraft.part.studies?.manufacture?.ops.length === 3);
  let face0 = await timeNow();
  ok(face0.plain === null && !/without/.test(face0.text), 'fields empty: one time, ' + face0.text);
  const gcode = async () => {
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-mpost]')]);
    const f = path.join(h.OUT, 'p.nc'); await d.saveAs(f);
    return fs.readFileSync(f, 'utf8');
  };
  const plan = async (accel, tol) => {
    await page.click('[data-mtab="setup"]');
    await setNum('[data-mplan="accel"]', accel);
    await setNum('[data-mplan="cornerTol"]', tol);
    return timeNow();
  };

  console.log('\n== time: many short moves (a pocket on the flange)');
  const faceA = await plan(500, 0.05);
  ok(faceA.s >= face0.s && faceA.s - face0.s <= Math.max(2, 0.05 * face0.s), `the Face pass changes little at 500 mm/s²: ${face0.text} → ${faceA.text}`);
  await choose('design');
  await pc((t) => window.partcraft.openText(t, 'FlangeT.partcraft.json'), JSON.stringify(F.flange().part));
  await built();
  await choose('manufacture');
  await page.click('[data-mnew]');
  await page.click('[data-mtab="ops"]');
  await tool('manufacture-pocket');
  await page.waitForSelector('[data-mop]');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const pcw = window.partcraft, s = JSON.parse(JSON.stringify(pcw.part.studies.manufacture));
    s.ops[0].geo = { faces: pcw.regen.faces.filter((f) => f.name === 'f2.side:l17').map((f) => ({ name: f.name, at: f.at })), edges: [] };
    pcw.host.setStudy('manufacture', s, 'picks');
  });
  const T = await timeNow();
  const text0 = await gcode();
  const a500 = await plan(500, 0.05);
  ok(a500.plain === T.s && a500.s > T.s && /without acceleration/.test(a500.text), `500 mm/s², 0.05 mm: ${a500.text} (plain ${T.text})`);
  await h.shot?.('time-both');
  const textA = await gcode();
  const [sheetPage] = await Promise.all([h.ctx.waitForEvent('page', { timeout: 30000 }).catch(() => null), page.click('[data-msheet]')]);
  if (sheetPage) {
    await sheetPage.waitForSelector('[data-s="total"], body', { timeout: 15000 });
    await sheetPage.waitForTimeout(800);
    ok(/without acceleration/.test(await sheetPage.content()), 'the setup sheet shows both times');
    await sheetPage.close();
  } else ok(false, 'the setup sheet opens');
  const fast = await plan(100000, 0.05);
  ok(Math.abs(fast.s - T.s) <= Math.max(1, 0.01 * T.s), `100000 mm/s² is within one percent of the plain time: ${fast.text} against ${T.text}`);
  const none = await plan('', '');
  ok(none.s === T.s && none.plain === null && !/without/.test(none.text), 'fields cleared: the first time again, ' + none.text);
  const m = (await study()).setup.machine;
  ok(!('accel' in m) && !('cornerTol' in m), 'and nothing is left in the setup');
  const strip = (s) => s.split('\n').filter((l) => !/\d{4}-\d\d-\d\d/.test(l)).join('\n');
  ok(strip(text0) === strip(textA) && strip(text0) === strip(await gcode()) && text0.length > 200, 'the program text is the same with and without (' + text0.split('\n').length + ' lines)');

  console.log('\n== machines: the fields travel with a named machine');
  await page.click('[data-mtab="setup"]');
  await page.click('[data-mmachnew]');
  await page.fill('[data-mmachname]', 'T1757'); await page.press('[data-mmachname]', 'Tab');
  await setNum('[data-mmachdraft] [data-mplan="accel"]', 700);
  await setNum('[data-mmachdraft] [data-mplan="cornerTol"]', 0.02);
  await page.click('[data-mmachsave]');
  await page.waitForSelector('[data-mmachdraft]', { state: 'detached' });
  await page.selectOption('[data-mmachpick]', { label: 'T1757' });
  await page.waitForFunction(() => window.partcraft.part.studies.manufacture.setup.machine.accel === 700);
  ok((await study()).setup.machine.cornerTol === 0.02, 'choosing a machine fills acceleration and tolerance');
  await pc(() => { localStorage.removeItem('partcraft.machines'); localStorage.removeItem('partcraft.camtemplates'); });
  await choose('design');
  ok(h.problems.length === 0, 'no console errors' + (h.problems.length ? ':\n    ' + h.problems.join('\n    ') : ''));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { startHarness, cliArgs } = await import('./browser-harness.mjs');
  const h = await startHarness({ ...cliArgs() });
  try { await run(h); } catch (err) { await h.failed(err); }
  await h.finish();
}
