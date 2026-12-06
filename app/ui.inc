<?php
// SPDX-License-Identifier: Apache-2.0
/**
 * PartCraft part-modeling UI (rendered inside app-shell.inc; $app, $__area, $__build and $__manifest are set).
 * Server-rendered: toolbar, feature tree, properties and status bar. partcraft.js runs the model.
 * Parts open and save on this computer; nothing here posts anywhere.
 *
 *   top     toolbar (role="toolbar", a direct child of <main>): file · edit · view · workspace · sketch · features · drawing · assembly —
 *           workspace = the switcher (workspaces.js fills it; Design is these groups, the other workspaces' groups are
 *           added by partcraft.js after Design's groups and shown only in their workspace);
 *           edit = Undo, Redo, Copy, Paste + "More" (cut, copy, paste, paste in place, duplicate, delete, select all / none);
 *           partcraft.js enables each by context (sketch / history / assembly) and says why one is off in its title
 *           contextual: the sketch tools show while a sketch is open (features hide), the drawing tools on the
 *           drawing sheet, the assembly tools in an assembly
 *   stage   … plus the drawing sheet (SVG, sheetview.js) in drawing mode
 *   left    feature history (planes, sketches, features, rollback bar) · part facts
 *   stage   the 3D view (WebGL canvas) with the sketch editor's 2D canvas over it
 *   right   properties of the selected feature / sketch geometry / picked face
 *   bottom  status bar (coordinates, messages, sketch state)
 */
Lang::use($__build); echo Lang::bootTag();   // language files (docs/LANG.md); harmless once app-shell.inc does it
/** Lang::e() text whose fills are trusted markup (<kbd>, <code>, <strong>): the text is escaped, then each fill put in. */
$__lx = static function (string $key, array $html): string {
    $mark = [];
    foreach (array_keys($html) as $i => $k) $mark[$k] = "\u{E000}" . $i . "\u{E001}";
    return strtr(Lang::e($key, $mark), array_combine(array_values($mark), array_values($html)));
};
$__tools = [
    'File' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['new', 'file-earmark-plus', Lang::t('ui.tb.file.new'), Lang::t('ui.tb.file.new.title')],
        ['open', 'folder2-open', Lang::t('ui.tb.file.open'), Lang::t('ui.tb.file.open.title')],
        ['save', 'download', Lang::t('ui.tb.file.save'), Lang::t('ui.tb.file.save.title')],
        ['save-older', 'clock-history', Lang::t('ui.tb.file.save_older'), Lang::t('ui.tb.file.save_older.title')],   // 0.11 DC.27: a copy for 0.10 and older (Save writes the large ids)
        ['close', 'x-square', Lang::t('ui.tb.file.close'), Lang::t('ui.tb.file.close.title')],   // 0.12 FX.666 (m-1711)
        ['std-part', 'nut', Lang::t('ui.tb.file.std_part'), Lang::t('ui.tb.file.std_part.title')],
        ['documents', 'folder2-open', Lang::t('input.cmd.file.documents'), Lang::t('sx.vault.cmd.help')],   // 0.8 SU.1058 (vault-08, mounted by engineer): the Documents panel
    ],
    'Edit' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['undo', 'arrow-counterclockwise', Lang::t('ui.tb.edit.undo'), Lang::t('ui.tb.edit.undo.title')],
        ['redo', 'arrow-clockwise', Lang::t('ui.tb.edit.redo'), Lang::t('ui.tb.edit.redo.title')],
        ['copy', 'copy', Lang::t('ui.tb.edit.copy'), Lang::t('ui.tb.edit.copy.title')],
        ['paste', 'clipboard-plus', Lang::t('ui.tb.edit.paste'), Lang::t('ui.tb.edit.paste.title')],
    ],
    'View' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['view-fit', 'arrows-fullscreen', Lang::t('ui.tb.view.view_fit'), Lang::t('ui.tb.view.view_fit.title')],
        ['view-normal', 'bullseye', Lang::t('ui.tb.view.view_normal'), Lang::t('ui.tb.view.view_normal.title')],
    ],
    'Sketch' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['sketch', 'pencil-square', Lang::t('ui.tb.sketch.sketch'), Lang::t('ui.tb.sketch.sketch.title')],
        ['exit-sketch', 'box-arrow-right', Lang::t('ui.tb.sketch.exit_sketch'), Lang::t('ui.tb.sketch.exit_sketch.title')],
        ['tool-line', 'slash-lg', Lang::t('ui.tb.sketch.tool_line'), Lang::t('ui.tb.sketch.tool_line.title')],
        ['tool-rect', 'square', Lang::t('ui.tb.sketch.tool_rect'), Lang::t('ui.tb.sketch.tool_rect.title')],
        ['tool-circle', 'circle', Lang::t('ui.tb.sketch.tool_circle'), Lang::t('ui.tb.sketch.tool_circle.title')],
        ['tool-arc', 'bezier2', Lang::t('ui.tb.sketch.tool_arc'), Lang::t('ui.tb.sketch.tool_arc.title')],
        ['tool-point', 'dot', Lang::t('ui.tb.sketch.tool_point'), Lang::t('ui.tb.sketch.tool_point.title')],
        ['tool-centerline', 'dash-lg', Lang::t('ui.tb.sketch.tool_centerline'), Lang::t('ui.tb.sketch.tool_centerline.title')],
        ['tool-fillet', 'bezier', Lang::t('ui.tb.sketch.tool_fillet'), Lang::t('ui.tb.sketch.tool_fillet.title')],
        ['tool-spline', 'activity', Lang::t('ui.tb.sketch.tool_spline'), Lang::t('ui.tb.sketch.tool_spline.title')],
        ['tool-trim', 'scissors', Lang::t('ui.tb.sketch.tool_trim'), Lang::t('ui.tb.sketch.tool_trim.title')],
        ['tool-dimension', 'rulers', Lang::t('ui.tb.sketch.tool_dimension'), Lang::t('ui.tb.sketch.tool_dimension.title')],
        ['construction', 'distribute-horizontal', Lang::t('ui.tb.sketch.construction'), Lang::t('ui.tb.sketch.construction.title')],
    ],
    'Features' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['extrude', 'box-arrow-up', Lang::t('ui.tb.features.extrude'), Lang::t('ui.tb.features.extrude.title')],
        ['cut-extrude', 'box-arrow-in-down', Lang::t('ui.tb.features.cut_extrude'), Lang::t('ui.tb.features.cut_extrude.title')],
        ['revolve', 'arrow-repeat', Lang::t('ui.tb.features.revolve'), Lang::t('ui.tb.features.revolve.title')],
        ['hole', 'record-circle', Lang::t('ui.tb.features.hole'), Lang::t('ui.tb.features.hole.title')],
        ['lpattern', 'grid-3x2-gap', Lang::t('ui.tb.features.lpattern'), Lang::t('ui.tb.features.lpattern.title')],
        ['cpattern', 'arrow-clockwise', Lang::t('ui.tb.features.cpattern'), Lang::t('ui.tb.features.cpattern.title')],
        ['cellgrid', 'grid-3x3', Lang::t('ui.tb.features.cellgrid'), Lang::t('ui.tb.features.cellgrid.title')],   /* 0.13 MW.27 */
        ['mirror', 'symmetry-vertical', Lang::t('ui.tb.features.mirror'), Lang::t('ui.tb.features.mirror.title')],
        ['fillet', 'app', Lang::t('ui.tb.features.fillet'), Lang::t('ui.tb.features.fillet.title')],
        ['chamfer', 'hexagon', Lang::t('ui.tb.features.chamfer'), Lang::t('ui.tb.features.chamfer.title')],
        ['shell', 'box2', Lang::t('ui.tb.features.shell'), Lang::t('ui.tb.features.shell.title')],
        ['defeature', 'eraser', Lang::t('ui.tb.features.defeature'), Lang::t('ui.tb.features.defeature.title')],   /* 0.13 MW.14 */
        ['cornerrelief', 'record-circle', Lang::t('ui.tb.features.cornerrelief'), Lang::t('ui.tb.features.cornerrelief.title')],   /* 0.13 MW.19 */
        ['pick-done', 'check2-square', Lang::t('ui.tb.features.pick_done'), Lang::t('ui.tb.features.pick_done.title')],
    ],
    'Drawing' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['drawing', 'easel', Lang::t('ui.tb.drawing.drawing'), Lang::t('ui.tb.drawing.drawing.title')],
        ['dr-datum', 'triangle', Lang::t('ui.tb.drawing.dr_datum'), Lang::t('ui.tb.drawing.dr_datum.title')],
        ['dr-fcf', 'border-outer', Lang::t('ui.tb.drawing.dr_fcf'), Lang::t('ui.tb.drawing.dr_fcf.title')],
        ['dr-finish', 'check2', Lang::t('ui.tb.drawing.dr_finish'), Lang::t('ui.tb.drawing.dr_finish.title')],
        ['dr-detail', 'zoom-in', Lang::t('ui.tb.drawing.dr_detail'), Lang::t('ui.tb.drawing.dr_detail.title')],
        ['dr-pdf', 'file-earmark-pdf', Lang::t('ui.tb.drawing.dr_pdf'), Lang::t('ui.tb.drawing.dr_pdf.title')],
        ['dr-back', 'box-arrow-left', Lang::t('ui.tb.drawing.dr_back'), Lang::t('ui.tb.drawing.dr_back.title')],
    ],
    'Assembly' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['asm-new', 'boxes', Lang::t('ui.tb.assembly.asm_new'), Lang::t('ui.tb.assembly.asm_new.title')],
        ['asm-back', 'box-arrow-in-left', Lang::t('ui.tb.assembly.asm_back'), Lang::t('ui.tb.assembly.asm_back.title')],
        ['asm-insert-copy', 'plus-square', Lang::t('ui.tb.assembly.asm_insert_copy'), Lang::t('ui.tb.assembly.asm_insert_copy.title')],
        ['asm-insert-file', 'box-arrow-in-down', Lang::t('ui.tb.assembly.asm_insert_file'), Lang::t('ui.tb.assembly.asm_insert_file.title')],
        ['asm-insert-sub', 'diagram-3', Lang::t('ui.tb.assembly.asm_insert_sub'), Lang::t('ui.tb.assembly.asm_insert_sub.title')],   // ORS4.4
        ['asm-joint', 'link-45deg', Lang::t('ui.tb.assembly.asm_joint'), Lang::t('ui.tb.assembly.asm_joint.title')],
        ['asm-couple', 'gear', Lang::t('ui.tb.assembly.asm_couple'), Lang::t('ui.tb.assembly.asm_couple.title')],   // ORS4.4
        ['asm-fasten', 'nut', Lang::t('ui.tb.assembly.asm_fasten'), Lang::t('ui.tb.assembly.asm_fasten.title')],   // ORS4.16
        ['asm-check', 'exclamation-diamond', Lang::t('ui.tb.assembly.asm_check'), Lang::t('ui.tb.assembly.asm_check.title')],
        ['asm-stackup', 'rulers', Lang::t('ui.tb.assembly.asm_stackup'), Lang::t('ui.tb.assembly.asm_stackup.title')],
        ['asm-motion', 'speedometer2', Lang::t('ui.tb.assembly.asm_motion'), Lang::t('ui.tb.assembly.asm_motion.title')],
        ['asm-contact', 'layers-half', Lang::t('ui.tb.assembly.asm_contact'), Lang::t('ui.tb.assembly.asm_contact.title')],
        ['asm-slow', 'hourglass-split', Lang::t('ui.tb.assembly.asm_slow'), Lang::t('ui.tb.assembly.asm_slow.title')],   // 0.13 MW.119
        ['asm-edit', 'pencil', Lang::t('ui.tb.assembly.asm_edit'), Lang::t('ui.tb.assembly.asm_edit.title')],
        ['asm-close', 'x-square', Lang::t('ui.tb.assembly.asm_close'), Lang::t('ui.tb.assembly.asm_close.title')],
    ],
];
?>
<main id="main" class="pc" data-partcraft>
  <h1 class="visually-hidden"><?= Lang::e('ui.page.h1', ['app' => $app['name']]) ?></h1>

  <div class="pc-tools" role="toolbar" aria-label="<?= Lang::e('ui.tb.aria') ?>">
    <?php foreach ($__tools as $__group => $__items): ?>
      <?php if ($__group === 'Sketch'): /* ORS4 menu order: File, Edit, View come first; the switcher stands before the workspace's own groups */ ?><?php /* i18n-ignore: the group's key, not shown */ ?>
      <div class="pc-tool-group pc-ws" role="group" aria-label="Workspace" data-group="workspace"><?php /* i18n-ignore: a group's aria-label is its key in the shell's saved toolbar arrangement (Settings › Arrange the toolbar); translating it would lose saved arrangements per language */ ?>
        <label class="pc-tool-label" for="pc-workspace"><?= Lang::e('ui.tb.group.workspace') ?></label>
        <div class="pc-tool-row">
          <select class="pc-select pc-ws-select" id="pc-workspace" data-workspace title="<?= Lang::e('ui.tb.workspace.title') ?>">
            <option value="design"><?= Lang::e('ui.tb.workspace.design') ?></option>
          </select>
        </div>
      </div>
      <?php endif; ?>
      <?php /* i18n-ignore: a group's aria-label is its key in the shell's saved toolbar arrangement; translating it would lose saved arrangements per language. The visible name below is translated. */ ?>
      <div class="pc-tool-group" role="group" aria-label="<?= e($__group) ?>" data-group="<?= e(strtolower($__group)) ?>">
        <span class="pc-tool-label" aria-hidden="true"><?= Lang::e('ui.tb.group.' . strtolower($__group)) ?></span>
        <div class="pc-tool-row">
          <?php foreach ($__items as [$__cmd, $__icon, $__label, $__title]): ?>
            <button type="button" class="pc-tool" data-cmd="<?= e($__cmd) ?>" title="<?= e($__title) ?>">
              <i class="bi bi-<?= e($__icon) ?>" aria-hidden="true"></i><span><?= e($__label) ?></span>
            </button>
          <?php endforeach; ?>
          <?php if ($__group === 'Features'): ?><?php /* i18n-ignore: the group's key, not shown */ ?>
            <details class="pc-menu" data-features-menu>
              <summary class="pc-tool" title="<?= Lang::e('ui.tb.features.more.title') ?>"><i class="bi bi-plus-square-dotted" aria-hidden="true"></i><span><?= Lang::e('ui.tb.more') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <?php foreach ([
                    ['revolve-cut', 'arrow-clockwise', Lang::t('ui.tb.fmore.revolve_cut'), Lang::t('ui.tb.fmore.revolve_cut.title')],
                    ['sketch-photo', 'image', Lang::t('ui.tb.fmore.sketch_photo'), Lang::t('ui.tb.fmore.sketch_photo.title')],
                    ['sketch-magnet', 'magnet', Lang::t('ui.tb.fmore.sketch_magnet'), Lang::t('ui.tb.fmore.sketch_magnet.title')],   /* 0.8 SG.7+ */
                    'ui.tb.fmore.h.shapes',
                    ['shape-box', 'box', Lang::t('ui.tb.fmore.shape_box'), Lang::t('ui.tb.fmore.shape_box.title')],   /* 0.13 MW.17 */
                    ['shape-cylinder', 'database', Lang::t('ui.tb.fmore.shape_cylinder'), Lang::t('ui.tb.fmore.shape_cylinder.title')],   /* 0.13 MW.17 */
                    ['shape-cone', 'triangle', Lang::t('ui.tb.fmore.shape_cone'), Lang::t('ui.tb.fmore.shape_cone.title')],   /* 0.13 MW.17 */
                    ['shape-sphere', 'globe', Lang::t('ui.tb.fmore.shape_sphere'), Lang::t('ui.tb.fmore.shape_sphere.title')],   /* 0.13 MW.17 */
                    ['shape-torus', 'record-circle', Lang::t('ui.tb.fmore.shape_torus'), Lang::t('ui.tb.fmore.shape_torus.title')],   /* 0.13 MW.17 */
                    'ui.tb.fmore.h.boxlid',
                    ['boxlid-sizes', 'box-seam', Lang::t('ui.tb.fmore.boxlid_sizes'), Lang::t('ui.tb.fmore.boxlid_sizes.title')],   /* 0.13 MW.21 */
                    ['boxlid-opening', 'box-arrow-in-down', Lang::t('ui.tb.fmore.boxlid_opening'), Lang::t('ui.tb.fmore.boxlid_opening.title')],   /* 0.13 MW.21 */
                    ['cutter', 'scissors', Lang::t('ui.tb.fmore.cutter'), Lang::t('ui.tb.fmore.cutter.title')],   /* 0.13 MW.56 */
                    'ui.tb.fmore.h.hardware',
                    ['hardware-standoff', 'tools', Lang::t('ui.tb.fmore.hardware_standoff'), Lang::t('ui.tb.fmore.hardware_standoff.title')],   /* 0.13 MW.30 */
                    ['hardware-clip', 'paperclip', Lang::t('ui.tb.fmore.hardware_clip'), Lang::t('ui.tb.fmore.hardware_clip.title')],   /* 0.13 MW.30 */
                    ['hardware-hinge', 'door-open', Lang::t('ui.tb.fmore.hardware_hinge'), Lang::t('ui.tb.fmore.hardware_hinge.title')],   /* 0.13 MW.30 */
                    ['hardware-knob', 'dice-1', Lang::t('ui.tb.fmore.hardware_knob'), Lang::t('ui.tb.fmore.hardware_knob.title')],   /* 0.13 MW.91 */
                    ['hardware-bracket', 'bounding-box-circles', Lang::t('ui.tb.fmore.hardware_bracket'), Lang::t('ui.tb.fmore.hardware_bracket.title')],   /* 0.13 MW.92 */
                    ['hardware-hook', 'arrow-return-right', Lang::t('ui.tb.fmore.hardware_hook'), Lang::t('ui.tb.fmore.hardware_hook.title')],   /* 0.13 MW.93 */
                    'ui.tb.fmore.h.gears',
                    ['gear-spur', 'gear', Lang::t('ui.tb.fmore.gear_spur'), Lang::t('ui.tb.fmore.gear_spur.title')],   /* 0.13 MW.18 */
                    ['gear-helical', 'gear-wide', Lang::t('ui.tb.fmore.gear_helical'), Lang::t('ui.tb.fmore.gear_helical.title')],   /* 0.13 MW.18 */
                    ['gear-herringbone', 'gear-wide-connected', Lang::t('ui.tb.fmore.gear_herringbone'), Lang::t('ui.tb.fmore.gear_herringbone.title')],   /* 0.13 MW.18 */
                    ['gear-ring', 'record-circle', Lang::t('ui.tb.fmore.gear_ring'), Lang::t('ui.tb.fmore.gear_ring.title')],   /* 0.13 MW.18 */
                    ['gear-rack', 'distribute-horizontal', Lang::t('ui.tb.fmore.gear_rack'), Lang::t('ui.tb.fmore.gear_rack.title')],   /* 0.13 MW.18 */
                    ['knurl', 'border-all', Lang::t('ui.tb.fmore.knurl'), Lang::t('ui.tb.fmore.knurl.title')],   /* 0.13 MW.18 */
                    'ui.tb.fmore.h.cellgrid',
                    ['cellgrid', 'grid-3x3', Lang::t('ui.tb.fmore.cellgrid'), Lang::t('ui.tb.fmore.cellgrid.title')],   /* 0.13 MW.27 */
                    'ui.tb.fmore.h.emboss',
                    ['emboss', 'fonts', Lang::t('ui.tb.fmore.emboss'), Lang::t('ui.tb.fmore.emboss.title')],   /* 0.13 ORS4.26 */
                    'ui.tb.fmore.h.dome',
                    ['dome', 'brightness-alt-high', Lang::t('ui.tb.fmore.dome'), Lang::t('ui.tb.fmore.dome.title')],   /* 0.13 MW.43 */
                    'ui.tb.fmore.h.reference',
                    ['plane', 'square-half', Lang::t('ui.tb.fmore.plane'), Lang::t('ui.tb.fmore.plane.title')],
                    ['axis', 'arrows-vertical', Lang::t('ui.tb.fmore.axis'), Lang::t('ui.tb.fmore.axis.title')],
                    ['point', 'crosshair', Lang::t('ui.tb.fmore.point'), Lang::t('ui.tb.fmore.point.title')],
                    ['helix', 'tornado', Lang::t('ui.tb.fmore.helix'), Lang::t('ui.tb.fmore.helix.title')],   /* 0.13 MW.2 */
                    'ui.tb.fmore.h.sweep',
                    ['sweep', 'bezier2', Lang::t('ui.tb.fmore.sweep'), Lang::t('ui.tb.fmore.sweep.title')],
                    ['coil', 'hurricane', Lang::t('ui.tb.fmore.coil'), Lang::t('ui.tb.fmore.coil.title')],   /* 0.13 MW.2 */
                    ['loft', 'layers', Lang::t('ui.tb.fmore.loft'), Lang::t('ui.tb.fmore.loft.title')],
                    ['draft', 'triangle-half', Lang::t('ui.tb.fmore.draft'), Lang::t('ui.tb.fmore.draft.title')],
                    'ui.tb.fmore.h.bodies',
                    ['combine', 'union', Lang::t('ui.tb.fmore.combine'), Lang::t('ui.tb.fmore.combine.title')],
                    ['movebody', 'arrows-move', Lang::t('ui.tb.fmore.movebody'), Lang::t('ui.tb.fmore.movebody.title')],
                    ['scalebody', 'aspect-ratio', Lang::t('ui.tb.fmore.scalebody'), Lang::t('ui.tb.fmore.scalebody.title')],
                    ['pathpattern', 'bezier', Lang::t('ui.tb.fmore.pathpattern'), Lang::t('ui.tb.fmore.pathpattern.title')],
                    ['split', 'layout-split', Lang::t('ui.tb.fmore.split'), Lang::t('ui.tb.fmore.split.title')],   /* 0.13 MW.16 */
                    ['removebody', 'eraser', Lang::t('ui.tb.fmore.removebody'), Lang::t('ui.tb.fmore.removebody.title')],   /* 0.13 ORS4.28 */
                    ['envelope', 'bounding-box', Lang::t('ui.tb.fmore.envelope'), Lang::t('ui.tb.fmore.envelope.title')],   /* 0.13 ORS4.28 */
                    ['cells', 'grid-1x2', Lang::t('ui.tb.fmore.cells'), Lang::t('ui.tb.fmore.cells.title')],
                    ['web', 'diagram-2', Lang::t('ui.tb.fmore.web'), Lang::t('ui.tb.fmore.web.title')],
                    'ui.tb.fmore.h.surfaces',
                    ['patch', 'bandaid', Lang::t('ui.tb.fmore.patch'), Lang::t('ui.tb.fmore.patch.title')],
                    ['surfloft', 'layers-half', Lang::t('ui.tb.fmore.surfloft'), Lang::t('ui.tb.fmore.surfloft.title')],
                    ['gordon', 'grid-3x3', Lang::t('ui.tb.fmore.gordon'), Lang::t('ui.tb.fmore.gordon.title')],
                    ['stitch', 'link-45deg', Lang::t('ui.tb.fmore.stitch'), Lang::t('ui.tb.fmore.stitch.title')],
                    ['thicken', 'layers-fill', Lang::t('ui.tb.fmore.thicken'), Lang::t('ui.tb.fmore.thicken.title')],
                    ['offsetsurf', 'distribute-vertical', Lang::t('ui.tb.fmore.offsetsurf'), Lang::t('ui.tb.fmore.offsetsurf.title')],
                    ['extendsurf', 'arrows-angle-expand', Lang::t('ui.tb.fmore.extendsurf'), Lang::t('ui.tb.fmore.extendsurf.title')],
                    ['trimsurf', 'scissors', Lang::t('ui.tb.fmore.trimsurf'), Lang::t('ui.tb.fmore.trimsurf.title')],
                ] as $__m): ?>
                  <?php if (is_string($__m)): ?><hr><div class="pc-menu-h" role="presentation"><?= Lang::e($__m) ?></div><?php continue; endif; ?>
                  <button type="button" role="menuitem" data-cmd="<?= e($__m[0]) ?>" title="<?= e($__m[3]) ?>"><i class="bi bi-<?= e($__m[1]) ?>" aria-hidden="true"></i> <?= e($__m[2]) ?></button><?php /* i18n-ignore: $__m holds Lang::t() texts */ ?>
                <?php endforeach; ?>
                <?php foreach (['ui.tb.fmore.h.details', ['rib', 'triangle', 'rib.menu'], ['thread', 'nut', 'thread.menu'], ['member', 'bounding-box', 'weld.menu'], ['generated', 'cpu', 'gb.menu'], 'ui.tb.fmore.h.sheet', ['sheetbase', 'file-earmark', 'sheet.menu.base_mesh'], ['sheetflange', 'arrow-90deg-up', 'sheet.menu.flange_mesh'], ['sheetcontour', 'bezier2', 'sheet.menu.contour'], ['sheetmiter', 'bounding-box-circles', 'sheet.menu.miter'], ['sheethem', 'arrow-return-left', 'sheet.menu.hem'], ['sheetjog', 'bar-chart-steps', 'sheet.menu.jog'], ['sheetbend', 'slash-lg', 'sheet.menu.bend'], ['sheetcorner', 'border-outer', 'sheet.menu.corner'], ['sheetconvert', 'arrow-left-right', 'sheet.menu.convert']] as $__m): ?>
                  <?php if (is_string($__m)): ?><hr><div class="pc-menu-h" role="presentation"><?= Lang::e($__m) ?></div><?php continue; endif; ?>
                  <button type="button" role="menuitem" data-cmd="<?= e($__m[0]) ?>" title="<?= Lang::e($__m[2] . '.title') ?>"><i class="bi bi-<?= e($__m[1]) ?>" aria-hidden="true"></i> <?= Lang::e($__m[2]) ?></button>
                <?php endforeach; ?>
              </div>
            </details>
          <?php endif; ?>
          <?php if ($__group === 'Drawing'): /* ORS4.12 */ ?><?php /* i18n-ignore: the group's key, not shown */ ?>
            <details class="pc-menu" data-drawing-menu hidden>
              <summary class="pc-tool" title="<?= Lang::e('draw.menu.title') ?>"><i class="bi bi-window-plus" aria-hidden="true"></i><span><?= Lang::e('draw.menu') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <?php foreach ([['dr-section', 'layout-split', 'draw.menu.section'], ['dr-asection', 'chevron-compact-down', 'draw.menu.asection'], ['dr-aux', 'arrow-up-right-square', 'draw.menu.aux'], ['dr-breakout', 'circle-half', 'draw.menu.breakout'], ['dr-break', 'arrows-collapse-vertical', 'draw.menu.break'], null, ['dr-flat', 'bounding-box-circles', 'draw.menu.flat'], ['dr-addsheet', 'file-earmark-plus', 'draw.menu.addsheet']] as $__m): ?>
                  <?php if ($__m === null): ?><hr><?php continue; endif; ?>
                  <button type="button" role="menuitem" data-cmd="<?= e($__m[0]) ?>" title="<?= Lang::e($__m[2] . '.title') ?>"><i class="bi bi-<?= e($__m[1]) ?>" aria-hidden="true"></i> <?= Lang::e($__m[2]) ?></button>
                <?php endforeach; ?>
              </div>
            </details>
            <details class="pc-menu" data-annot-menu hidden><?php /* ORS4.13 notes, tables, symbols; ORS4.14 revisions, balloons, parts list; a third item = assembly drawings only */ ?>
              <summary class="pc-tool" title="<?= Lang::e('draw.ann.menu.title') ?>"><i class="bi bi-chat-left-text" aria-hidden="true"></i><span><?= Lang::e('draw.ann.menu') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <?php foreach (['draw.ann.h.add', ['note', 'card-text'], ['leader', 'chat-left-text'], ['weld', 'flag'], ['table', 'table'], ['hatch', 'paint-bucket'], ['hatchpoly', 'pentagon'], ['picture', 'image'],
                    'draw.ann.h.lines', ['line', 'slash-lg'], ['polyline', 'bezier2'], ['rect', 'square'], ['circle', 'circle'], ['guide', 'rulers'],
                    'draw.ann.h.rev', ['revtag', 'triangle'], ['issuerev', 'check2-square'],
                    'draw.ann.h.asm', ['balloon', '1-circle', true], ['autoballoon', 'diagram-3', true], ['partslist', 'list-ol', true], ['partscsv', 'filetype-csv', true],
                    'draw.ann.h.edit', ['copy', 'copy'], ['paste', 'clipboard'], ['duplicate', 'files'],
                    'draw.ann.h.align', ['align-left', 'align-start'], ['align-hcenter', 'align-center'], ['align-right', 'align-end'], ['align-top', 'align-top'], ['align-vcenter', 'align-middle'], ['align-bottom', 'align-bottom'], ['align-hspace', 'distribute-horizontal'], ['align-vspace', 'distribute-vertical']] as $__m): ?>
                  <?php if (is_string($__m)): ?><hr<?= $__m === 'draw.ann.h.asm' ? ' data-asm-sheet-only' : '' ?>><div class="pc-menu-h" role="presentation"<?= $__m === 'draw.ann.h.asm' ? ' data-asm-sheet-only' : '' ?>><?= Lang::e($__m) ?></div><?php continue; endif; ?>
                  <button type="button" role="menuitem" data-cmd="dr-<?= e($__m[0]) ?>"<?= isset($__m[2]) ? ' data-asm-sheet-only' : '' ?> title="<?= Lang::e('draw.ann.' . $__m[0] . '.title') ?>"><i class="bi bi-<?= e($__m[1]) ?>" aria-hidden="true"></i> <?= Lang::e('draw.ann.' . $__m[0]) ?></button>
                <?php endforeach; ?>
              </div>
            </details>
            <details class="pc-menu" data-dims-menu hidden><?php /* ORS4.11 dimensions, ORS4.15 following the part */ ?>
              <summary class="pc-tool" title="<?= Lang::e('draw.dim.menu.title') ?>"><i class="bi bi-rulers" aria-hidden="true"></i><span><?= Lang::e('draw.dim.menu') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <?php foreach ([['dim', 'rulers'], ['dimh', 'arrows'], ['dimv', 'arrows-vertical'], ['dimaligned', 'arrows-angle-expand'], ['dimangle', 'chevron-left'], ['dimradius', 'record-circle'], ['dimdiameter', 'slash-circle'], ['dimchain', 'link-45deg'], ['dimbaseline', 'bar-chart-steps'], null, ['callout', 'chat-left-text'], ['centremark', 'plus-circle'], ['centreline', 'distribute-horizontal'], 'draw.dim.menu.h.auto', ['modeldims', 'box-arrow-in-down'], ['autocallouts', 'chat-square-dots'], ['automarks', 'plus-square-dotted'], ['tidy', 'align-bottom'], 'draw.dim.menu.h.follow', ['checkdrawing', 'clipboard-check'], ['updatedrawing', 'arrow-repeat'], ['replacemodel', 'arrow-left-right']] as $__m): ?>
                  <?php if ($__m === null): ?><hr><?php continue; endif; ?>
                  <?php if (is_string($__m)): ?><hr><div class="pc-menu-h" role="presentation"><?= Lang::e($__m) ?></div><?php continue; endif; ?>
                  <button type="button" role="menuitem" data-cmd="dr-<?= e($__m[0]) ?>" title="<?= Lang::e('draw.dim.menu.' . $__m[0] . '.title') ?>"><i class="bi bi-<?= e($__m[1]) ?>" aria-hidden="true"></i> <?= Lang::e('draw.dim.menu.' . $__m[0]) ?></button>
                <?php endforeach; ?>
              </div>
            </details>
          <?php endif; ?>
          <?php if ($__group === 'Edit'): ?><?php /* i18n-ignore: the group's key, not shown */ ?>
            <details class="pc-menu" data-edit-menu>
              <summary class="pc-tool" title="<?= Lang::e('ui.tb.edit.more.title') ?>"><i class="bi bi-three-dots" aria-hidden="true"></i><span><?= Lang::e('ui.tb.more') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <?php foreach ([
                    ['cut', Lang::t('ui.tb.editmenu.cut'), 'Ctrl+X'], ['copy', Lang::t('ui.tb.editmenu.copy'), 'Ctrl+C'], ['paste', Lang::t('ui.tb.editmenu.paste'), 'Ctrl+V'], ['paste-in-place', Lang::t('ui.tb.editmenu.paste_in_place'), 'Ctrl+Shift+V'],
                    ['duplicate', Lang::t('ui.tb.editmenu.duplicate'), 'Ctrl+D'], ['delete', Lang::t('ui.tb.editmenu.delete'), 'Delete'], null,
                    ['select-all', Lang::t('ui.tb.editmenu.select_all'), 'Ctrl+A'], ['select-none', Lang::t('ui.tb.editmenu.select_none'), 'Esc'], null, ['my-objects', Lang::t('myobj.title'), ''],   // 0.13 PO.3: My objects (no key)   // i18n-ignore: the third item of each is a key name (Ctrl+X, Delete, Esc) shown in <kbd>
                ] as $__m): ?>
                  <?php if ($__m === null): ?><hr><?php continue; endif; ?>
                  <button type="button" role="menuitem" data-cmd="<?= e($__m[0]) ?>"><?= e($__m[1]) ?><?php if ($__m[2] !== ''): ?> <kbd><?= e($__m[2]) ?></kbd><?php endif; ?></button><?php /* i18n-ignore: $__m[1] is a Lang::t() text, $__m[2] a key name */ ?>
                <?php endforeach; ?>
              </div>
            </details>
          <?php endif; ?>
          <?php if ($__group === 'Sketch'): ?><?php /* i18n-ignore: the group's key, not shown */ ?>
            <details class="pc-menu" data-sketch-menu hidden>
              <summary class="pc-tool" title="<?= Lang::e('ui.tb.sketch.more.title') ?>"><i class="bi bi-three-dots" aria-hidden="true"></i><span><?= Lang::e('ui.tb.more') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <?php foreach ([
                    ['tool-arc-3p', Lang::t('ui.tb.sketchmenu.arc_3p'), ''], ['tool-arc-sce', Lang::t('ui.tb.sketchmenu.arc_sce'), ''], ['tool-arc-sca', Lang::t('ui.tb.sketchmenu.arc_sca'), ''], ['tool-arc-scl', Lang::t('ui.tb.sketchmenu.arc_scl'), ''], ['tool-arc-sea', Lang::t('ui.tb.sketchmenu.arc_sea'), ''], ['tool-arc-sed', Lang::t('ui.tb.sketchmenu.arc_sed'), ''], ['tool-arc-ser', Lang::t('ui.tb.sketchmenu.arc_ser'), ''], ['tool-arc-cse', Lang::t('ui.tb.sketchmenu.arc_cse'), ''], ['tool-arc-csa', Lang::t('ui.tb.sketchmenu.arc_csa'), ''], ['tool-arc-csl', Lang::t('ui.tb.sketchmenu.arc_csl'), ''], ['tool-arc-con', Lang::t('ui.tb.sketchmenu.arc_con'), ''], null,   // i18n-ignore: the arc methods (0.9 FX.137)
                    ['tool-cspline', Lang::t('ui.tb.sketchmenu.tool_cspline'), ''], ['tool-extend', Lang::t('ui.tb.sketchmenu.tool_extend'), 'E'], ['tool-offset', Lang::t('ui.tb.sketchmenu.tool_offset'), 'O'], ['tool-mirror', Lang::t('ui.tb.sketchmenu.tool_mirror'), 'M'], null,   // i18n-ignore: the third item is a shortcut key
                    ['tool-polygon', Lang::t('ui.tb.sketchmenu.tool_polygon'), ''], ['tool-slot', Lang::t('ui.tb.sketchmenu.tool_slot'), ''], null,
                    ['tool-rect-center', Lang::t('ui.tb.sketchmenu.rect_center'), ''], ['tool-rect-3p', Lang::t('ui.tb.sketchmenu.rect_3p'), ''], ['tool-rect-rounded', Lang::t('ui.tb.sketchmenu.rect_rounded'), ''], ['tool-circle-2p', Lang::t('ui.tb.sketchmenu.circle_2p'), ''], ['tool-circle-3p', Lang::t('ui.tb.sketchmenu.circle_3p'), ''], ['tool-circle-tangent', Lang::t('ui.tb.sketchmenu.circle_tangent'), ''],   // 0.13 ORS4.22
                    ['tool-polygon-side', Lang::t('ui.tb.sketchmenu.polygon_side'), ''], ['tool-polygon-around', Lang::t('ui.tb.sketchmenu.polygon_around'), ''], ['tool-slot-overall', Lang::t('ui.tb.sketchmenu.slot_overall'), ''], ['tool-slot-center', Lang::t('ui.tb.sketchmenu.slot_center'), ''], ['tool-slot-arc', Lang::t('ui.tb.sketchmenu.slot_arc'), ''], ['tool-line-mid', Lang::t('ui.tb.sketchmenu.line_mid'), ''], null,
                    ['tool-chamfer', Lang::t('ui.tb.sketchmenu.chamfer'), ''], ['tool-chamfer-2d', Lang::t('ui.tb.sketchmenu.chamfer_2d'), ''], ['tool-chamfer-angle', Lang::t('ui.tb.sketchmenu.chamfer_angle'), ''], null,
                    ['tool-sk-move', Lang::t('ui.tb.sketchmenu.sk_move'), ''], ['tool-sk-copy', Lang::t('ui.tb.sketchmenu.sk_copy'), ''], ['tool-sk-rotate', Lang::t('ui.tb.sketchmenu.sk_rotate'), ''], ['tool-sk-scale', Lang::t('ui.tb.sketchmenu.sk_scale'), ''], ['tool-sk-split', Lang::t('ui.tb.sketchmenu.sk_split'), ''], ['tool-sk-divide', Lang::t('ui.tb.sketchmenu.sk_divide'), ''], ['tool-spline-point', Lang::t('ui.tb.sketchmenu.spline_point'), ''], ['tool-spline-end', Lang::t('ui.tb.sketchmenu.spline_end'), ''],   // 0.13 ORS4.23
                    ['sk-select-chain', Lang::t('ui.tb.sketchmenu.sk_select_chain'), ''], ['sk-check-profile', Lang::t('ui.tb.sketchmenu.sk_check_profile'), ''], ['sk-tie-ends', Lang::t('ui.tb.sketchmenu.sk_tie_ends'), ''], ['sk-add-relations', Lang::t('ui.tb.sketchmenu.sk_add_relations'), ''], ['sk-fit-relation', Lang::t('ui.tb.sketchmenu.sk_fit_relation'), ''], ['sk-hide-relations', Lang::t('ui.tb.sketchmenu.sk_hide_relations'), ''], ['sketch-replane', Lang::t('ui.tb.sketchmenu.sk_replane'), ''], ['sketch-replace', Lang::t('ui.tb.sketchmenu.sk_replace'), ''], null,
                    ['tool-airfoil', Lang::t('ui.tb.sketchmenu.airfoil'), ''], ['tool-airfoil-file', Lang::t('ui.tb.sketchmenu.airfoil_file'), ''], ['tool-formula', Lang::t('ui.tb.sketchmenu.formula'), ''], ['tool-svg', Lang::t('ui.tb.sketchmenu.svg'), ''], null,   // 0.13 ORS4.24
                    ['tool-xline', Lang::t('ui.tb.sketchmenu.xline'), ''], ['tool-xline-h', Lang::t('ui.tb.sketchmenu.xline_h'), ''], ['tool-xline-v', Lang::t('ui.tb.sketchmenu.xline_v'), ''], ['tool-xline-angle', Lang::t('ui.tb.sketchmenu.xline_angle'), ''], ['tool-xline-bisect', Lang::t('ui.tb.sketchmenu.xline_bisect'), ''], ['tool-xline-parallel', Lang::t('ui.tb.sketchmenu.xline_parallel'), ''], ['tool-xline-perp', Lang::t('ui.tb.sketchmenu.xline_perp'), ''], ['tool-xline-tangent', Lang::t('ui.tb.sketchmenu.xline_tangent'), ''], null,
                    ['tool-ellipse', Lang::t('ui.tb.sketchmenu.tool_ellipse'), ''], ['tool-ellipse-arc', Lang::t('ui.tb.sketchmenu.tool_ellipse_arc'), ''], ['tool-tangent-arc', Lang::t('ui.tb.sketchmenu.tool_tangent_arc'), ''], ['tool-conic', Lang::t('ui.tb.sketchmenu.tool_conic'), ''], ['tool-text', Lang::t('ui.tb.sketchmenu.tool_text'), ''], null,   // ORS4.20, 0.13 MW.7
                    ['tool-lpattern', Lang::t('ui.tb.sketchmenu.tool_lpattern'), ''], ['tool-cpattern', Lang::t('ui.tb.sketchmenu.tool_cpattern'), ''], ['tool-ppattern', Lang::t('ui.tb.sketchmenu.tool_ppattern'), ''], null,
                    ['tool-project', Lang::t('ui.tb.sketchmenu.tool_project'), ''],
                ] as $__m): ?>
                  <?php if ($__m === null): ?><hr><?php continue; endif; ?>
                  <button type="button" role="menuitem" data-cmd="<?= e($__m[0]) ?>"><?= e($__m[1]) ?><?php /* i18n-ignore: Lang::t() text and a shortcut key */ ?><?php if ($__m[2] !== ''): ?> <kbd><?= e($__m[2]) ?></kbd><?php endif; ?></button>
                <?php endforeach; ?>
              </div>
            </details>
          <?php endif; ?>
          <?php if ($__group === 'View'): ?><?php /* i18n-ignore: the group's key, not shown */ ?>
            <details class="pc-menu" data-views-menu>
              <summary class="pc-tool" title="<?= Lang::e('views.menu.title') ?>"><i class="bi bi-box" aria-hidden="true"></i><span><?= Lang::e('ui.tb.views') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-measure" title="<?= Lang::e('ui.tb.views.measure.title') ?>"><?= Lang::e('ui.tb.views.measure') ?> <kbd>M</kbd></button>
                <button type="button" role="menuitem" data-cmd="view-mass" title="<?= Lang::e('ui.tb.views.mass.title') ?>"><?= Lang::e('ui.tb.views.mass') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-note" title="<?= Lang::e('ui.tb.views.note.title') ?>"><?= Lang::e('ui.tb.views.note') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-notes" title="<?= Lang::e('ui.tb.views.notes.title') ?>"><?= Lang::e('ui.tb.views.notes') ?></button>
                <button type="button" role="menuitem" data-cmd="view-frame-check" title="<?= Lang::e('ui.tb.views.frame.title') ?>"><?= Lang::e('ui.tb.views.frame') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-section" title="<?= Lang::e('section.menu.title') ?>"><?= Lang::e('section.menu') ?> <kbd>X</kbd></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-light" title="<?= Lang::e('asm.light.title') ?>"><?= Lang::e('asm.light.menu') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-draft" title="<?= Lang::e('draft.menu.title') ?>"><?= Lang::e('draft.menu') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-zebra" title="<?= Lang::e('analysis.menu.zebra.title') ?>"><?= Lang::e('analysis.menu.zebra') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-curvature" title="<?= Lang::e('analysis.menu.curvature.title') ?>"><?= Lang::e('analysis.menu.curvature') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="true" data-cmd="view-planes" title="<?= Lang::e('ui.tb.views.planes.title') ?>"><?= Lang::e('ui.tb.views.planes') ?></button>
                <hr>
                <?php foreach (['iso', 'front', 'back', 'top', 'bottom', 'right', 'left'] as $__v): ?>
                  <button type="button" role="menuitem" data-cmd="view-<?= e($__v) ?>"><?= Lang::e('ui.tb.view.' . $__v) ?></button>
                <?php endforeach; ?>
              </div>
            </details>
          <?php endif; ?>
          <?php if ($__group === 'File'): ?><?php /* i18n-ignore: the group's key, not shown */ ?>
            <details class="pc-menu" data-import-menu><?php /* SU.615, DC.125: one compact menu, so the File group stays narrow */ ?>
              <summary class="pc-tool" title="<?= Lang::e('ui.tb.import.title') ?>"><i class="bi bi-box-arrow-in-down" aria-hidden="true"></i><span><?= Lang::e('ui.tb.import') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <button type="button" role="menuitem" data-cmd="open-many-step" title="<?= Lang::e('ui.tb.file.open_many.title') ?>"><?= Lang::e('ui.tb.file.open_many') ?></button>
                <button type="button" role="menuitem" data-cmd="import-dxf" title="<?= Lang::e('ui.tb.file.import_dxf.title') ?>"><?= Lang::e('ui.tb.file.import_dxf') ?></button>
              </div>
            </details>
            <details class="pc-menu" data-export-menu>
              <summary class="pc-tool" title="<?= Lang::e('ui.tb.export.title') ?>"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i><span><?= Lang::e('ui.tb.export') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <button type="button" role="menuitem" data-cmd="export-print"><?= Lang::e('ui.tb.export.print') ?></button>
                <button type="button" role="menuitem" data-cmd="export-scaled" title="<?= Lang::e('ui.tb.export.scaled.title') ?>"><?= Lang::e('ui.tb.export.scaled') ?></button>
                <button type="button" role="menuitem" data-cmd="export-split" title="<?= Lang::e('ui.tb.export.split.title') ?>"><?= Lang::e('ui.tb.export.split') ?></button>
                <button type="button" role="menuitem" data-cmd="export-stl"><?= Lang::e('ui.tb.export.stl') ?></button>
                <button type="button" role="menuitem" data-cmd="export-3mf"><?= Lang::e('ui.tb.export.3mf') ?></button>
                <button type="button" role="menuitem" data-cmd="export-fbx"><?= Lang::e('ui.tb.export.fbx') ?></button><?php /* 0.13 ORS5.2 */ ?>
                <button type="button" role="menuitem" data-cmd="export-asm-print"><?= Lang::e('ui.tb.export.asmprint') ?></button><?php /* 0.13 MW.62 */ ?>
                <button type="button" role="menuitem" data-cmd="export-step"><?= Lang::e('ui.tb.export.step') ?></button>
                <button type="button" role="menuitem" data-cmd="export-brep" title="<?= Lang::e('ui.tb.export.brep.title') ?>"><?= Lang::e('ui.tb.export.brep') ?></button><?php /* 0.13 MW.3 */ ?>
                <button type="button" role="menuitem" data-cmd="export-step214"><?= Lang::e('ui.tb.export.step214') ?></button>
                <button type="button" role="menuitem" data-cmd="export-step-faceted"><?= Lang::e('ui.tb.export.step_faceted') ?></button>
                <button type="button" role="menuitem" data-cmd="export-step214-faceted"><?= Lang::e('ui.tb.export.step214_faceted') ?></button>
                <button type="button" role="menuitem" data-cmd="export-ifc" title="<?= Lang::e('ui.tb.export.ifc.title') ?>"><?= Lang::e('ui.tb.export.ifc') ?></button>
                <?php /* 0.10 SU.1814 (bim-part-link-10): part-link-pc.js. The command works only for a part that came from BimCraft (part.bimLink). */ ?>
                <button type="button" role="menuitem" data-cmd="link-save-back" title="<?= Lang::e('partlink.pc.menu_title') ?>"><?= Lang::e('partlink.pc.menu') ?></button>
                <button type="button" role="menuitem" data-cmd="export-usd" title="<?= Lang::e('usd.export.title') ?>"><?= Lang::e('usd.menu.usdz') ?></button><?php /* 0.7 XF.8 (session usd): usd-partcraft.js */ ?>
                <button type="button" role="menuitem" data-cmd="export-sw-step" title="<?= Lang::e('ui.tb.export.sw_step.title') ?>"><?= Lang::e('ui.tb.export.sw_step') ?></button>
                <button type="button" role="menuitem" data-cmd="export-sw-macro" title="<?= Lang::e('ui.tb.export.sw_macro.title') ?>"><?= Lang::e('ui.tb.export.sw_macro') ?></button>
                <a role="menuitem" class="pc-menu-link" data-sw-back href="<?= e($__build['url']) ?>CadCraftExport.swb" download="CadCraftExport.swb" title="<?= Lang::e('ui.tb.export.sw_back.title') ?>"><?= Lang::e('ui.tb.export.sw_back') ?></a>
                <button type="button" role="menuitem" data-cmd="export-dxf"><?= Lang::e('ui.tb.export.dxf') ?></button>
                <button type="button" role="menuitem" data-cmd="export-dxf2000" title="<?= Lang::e('ui.tb.export.dxf2000.title') ?>"><?= Lang::e('ui.tb.export.dxf2000') ?></button><?php /* DC.125 */ ?>
                <button type="button" role="menuitem" data-cmd="export-nest" title="<?= Lang::e('ui.tb.export.nest.title') ?>"><?= Lang::e('ui.tb.export.nest') ?></button>
                <button type="button" role="menuitem" data-cmd="export-sheets" title="<?= Lang::e('ui.tb.export.sheets.title') ?>"><?= Lang::e('ui.tb.export.sheets') ?></button>
                <button type="button" role="menuitem" data-cmd="export-laser" title="<?= Lang::e('ui.tb.export.laser.title') ?>"><?= Lang::e('ui.tb.export.laser') ?></button>
                <button type="button" role="menuitem" data-cmd="export-ccx" title="<?= Lang::e('ui.tb.export.ccx.title') ?>"><?= Lang::e('ui.tb.export.ccx') ?></button>
                <button type="button" role="menuitem" data-cmd="import-frd" title="<?= Lang::e('ui.tb.export.frd.title') ?>"><?= Lang::e('ui.tb.export.frd') ?></button>
                <button type="button" role="menuitem" data-cmd="export-drawing"><?= Lang::e('ui.tb.export.drawing') ?></button>
                <button type="button" role="menuitem" data-cmd="export-bom" hidden><?= Lang::e('ui.tb.export.bom') ?></button>
                <button type="button" role="menuitem" data-cmd="export-robot" title="<?= Lang::e('ui.tb.export.robot.title') ?>" hidden><?= Lang::e('ui.tb.export.robot') ?></button><?php /* ORS4.6 */ ?>
              </div>
            </details>
          <?php endif; ?>
        </div>
      </div>
    <?php endforeach; ?>
    <input type="file" class="visually-hidden" accept=".json,application/json,.step,.stp,.brep,.stl,.obj,.3mf,.3dm,.kicad_pcb,.dxf,.fcstd,.sldprt,.sldasm,.sc,.solidcraft,.igs,.iges,.usd,.usda,.usdc,.usdz,.f3d,.f3z,.ipt,.iam,.catpart,.prt,.par,.psm,.asm,.ics,.sat,.sab,.smt,.smb,.pvz,.eprt,.easm,.ad_prt" tabindex="-1" aria-hidden="true" data-file>
    <input type="file" class="visually-hidden" accept=".json,application/json" tabindex="-1" aria-hidden="true" data-insert-file>
  </div>

  <aside class="pc-panel pc-left" aria-label="<?= Lang::e('ui.left.aria') ?>">
    <section class="pc-sec">
      <div class="pc-sec-head">
        <h2 class="pc-h" data-part-name><?= Lang::e('ui.left.part_name') ?></h2>
        <span class="pc-roll" role="group" aria-label="<?= Lang::e('ui.roll.aria') ?>">
          <button type="button" class="pc-btn pc-btn-sm" data-roll="back" title="<?= Lang::e('ui.roll.back.title') ?>" aria-label="<?= Lang::e('ui.roll.back') ?>"><i class="bi bi-chevron-up" aria-hidden="true"></i></button>
          <button type="button" class="pc-btn pc-btn-sm" data-roll="forward" title="<?= Lang::e('ui.roll.forward.title') ?>" aria-label="<?= Lang::e('ui.roll.forward') ?>"><i class="bi bi-chevron-down" aria-hidden="true"></i></button>
          <button type="button" class="pc-btn pc-btn-sm" data-roll="end" title="<?= Lang::e('ui.roll.end.title') ?>" aria-label="<?= Lang::e('ui.roll.end') ?>"><i class="bi bi-chevron-bar-down" aria-hidden="true"></i></button>
        </span>
      </div>
      <ul class="pc-tree" role="tree" aria-label="<?= Lang::e('ui.left.aria') ?>" data-tree></ul>
      <p class="pc-note" data-tree-note><?= Lang::e('ui.left.note.edit') ?> <?= $__lx('ui.left.note.move', ['keys' => '<kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd>']) ?> <?= $__lx('ui.left.note.roll', ['back' => '<kbd>[</kbd>', 'forward' => '<kbd>]</kbd>', 'end' => '<kbd>End</kbd>']) ?><?php /* i18n-ignore: key names */ ?></p>
      <p class="pc-note" data-asm-note hidden><?= $__lx('ui.left.asm_note', ['key' => '<kbd>J</kbd>']) ?></p>
    </section>
    <section class="pc-sec">
      <h2 class="pc-h" data-facts-h><?= Lang::e('ui.left.facts') ?></h2>
      <dl class="pc-dl" data-facts></dl>
    </section>
  </aside>

  <section class="pc-stage" aria-label="<?= Lang::e('ui.stage.aria') ?>" data-stage>
    <canvas class="pc-gl" data-gl aria-label="<?= Lang::e('ui.stage.gl') ?>"></canvas>
    <canvas class="pc-sketch" data-sketch-canvas aria-label="<?= Lang::e('ui.stage.sketch') ?>" hidden></canvas>
    <input type="text" class="pc-dim-input" data-dim-input inputmode="decimal" autocomplete="off" spellcheck="false" hidden>
    <div class="pc-hint" data-hint>
      <p class="pc-hint-h"><?= Lang::e('ui.hint.h') ?></p>
      <ol>
        <li><?= $__lx('ui.hint.1', ['sketch' => '<strong>' . Lang::e('ui.tb.sketch.sketch') . '</strong>']) ?></li>
        <li><?= $__lx('ui.hint.2', ['line' => '<kbd>L</kbd>', 'rect' => '<kbd>R</kbd>', 'circle' => '<kbd>C</kbd>', 'dim' => '<kbd>D</kbd>']) ?></li>
        <li><?= $__lx('ui.hint.3', ['exit' => '<strong>' . Lang::e('ui.tb.sketch.exit_sketch') . '</strong>', 'extrude' => '<strong>' . Lang::e('ui.tb.features.extrude') . '</strong>', 'revolve' => '<strong>' . Lang::e('ui.tb.features.revolve') . '</strong>']) ?></li>
        <li><?= $__lx('ui.hint.4', ['file' => '<code>.partcraft.json</code>']) ?></li>
      </ol>
      <p class="pc-hint-sample"><button type="button" class="btn-line btn-sm-cc" data-hint-sample><i class="bi bi-lightning-charge" aria-hidden="true"></i> <?= Lang::e('ui.hint.trysample') ?></button></p>
      <div data-recent-files data-max="6"></div>
    </div>
    <div class="pc-sheet" data-sheet hidden></div>
    <div class="pc-drop" data-drop hidden><span><i class="bi bi-box-arrow-in-down-right" aria-hidden="true"></i> <?= Lang::e('ui.stage.drop') ?></span></div>
    <div class="pc-busy" data-busy hidden><span data-busy-text><?= Lang::e('ui.stage.busy') ?></span></div>
    <div class="pc-sketch-bar" data-sketch-bar hidden>
      <span class="pc-chip" data-sketch-state><?= Lang::e('ui.stage.sketch_state') ?></span>
      <span class="pc-sketch-name" data-sketch-name></span>
    </div>
    <div class="pc-touchbar" role="toolbar" aria-label="<?= Lang::e('touch.bar') ?>" data-touchbar hidden>
      <button type="button" class="pc-touchbtn" data-touch="add" aria-pressed="false" title="<?= Lang::e('touch.add.title') ?>"><i class="bi bi-plus-square" aria-hidden="true"></i> <?= Lang::e('touch.add') ?></button>
      <button type="button" class="pc-touchbtn" data-touch="done" title="<?= Lang::e('touch.done.title') ?>" hidden><i class="bi bi-check2" aria-hidden="true"></i> <?= Lang::e('touch.done') ?></button>
      <button type="button" class="pc-touchbtn" data-touch="esc" title="<?= Lang::e('touch.esc.title') ?>"><i class="bi bi-x-lg" aria-hidden="true"></i> <?= Lang::e('touch.esc') ?></button>
    </div>
  </section>

  <aside class="pc-panel pc-right" aria-label="<?= Lang::e('ui.right.props') ?>">
    <div class="pc-tabs" role="tablist" aria-label="<?= Lang::e('ui.right.aria') ?>" data-right-tabs>
      <button type="button" class="pc-tab" role="tab" id="pc-tab-props" aria-controls="pc-sec-props" aria-selected="true" data-tab="props"><?= Lang::e('ui.right.props') ?></button>
      <button type="button" class="pc-tab" role="tab" id="pc-tab-params" aria-controls="pc-sec-params" aria-selected="false" tabindex="-1" data-tab="params"><?= Lang::e('ui.right.params') ?></button>
      <button type="button" class="pc-tab" role="tab" id="pc-tab-script" aria-controls="pc-sec-script" aria-selected="false" tabindex="-1" data-tab="script" title="<?= Lang::e('ui.right.script.title') ?>"><?= Lang::e('ui.right.script') ?></button>
    </div>
    <section class="pc-sec" id="pc-sec-props" role="tabpanel" aria-labelledby="pc-tab-props">
      <h2 class="pc-h" data-props-h><?= Lang::e('ui.right.props') ?></h2>
      <div data-props></div>
    </section>
    <section class="pc-sec" id="pc-sec-params" role="tabpanel" aria-labelledby="pc-tab-params" hidden>
      <h2 class="pc-h"><?= Lang::e('ui.right.params') ?></h2>
      <div data-params></div>
    </section>
    <section class="pc-sec" id="pc-sec-script" role="tabpanel" aria-labelledby="pc-tab-script" hidden>
      <h2 class="pc-h"><?= Lang::e('ui.right.script') ?></h2>
      <p class="pc-note" data-script-tab-note><?= Lang::e('ui.right.script.note') ?></p>
      <div data-script-tab></div>
    </section>
  </aside>

  <footer class="pc-status" aria-label="<?= Lang::e('ui.status.aria') ?>">
    <output class="pc-coords" data-coords></output>
    <span class="pc-status-msg" data-status role="status" aria-live="polite"></span>
    <span class="pc-chip" data-kernel title="<?= Lang::e('ui.status.kernel.title') ?>"></span>
    <span class="pc-chip" data-bim-link hidden></span>
    <span class="pc-chip" data-build-state></span>
  </footer>
</main>
