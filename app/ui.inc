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
        ['new-drawing', 'file-earmark-richtext', Lang::t('ui.tb.file.new_drawing'), Lang::t('ui.tb.file.new_drawing.title')],   /* MW.1433 */
        ['save', 'download', Lang::t('ui.tb.file.save'), Lang::t('ui.tb.file.save.title')],
        ['design-kind', 'boxes', Lang::t('ui.tb.file.design_kind'), Lang::t('ui.tb.file.design_kind.title')],   // 0.15 MW.392
        ['save-older', 'clock-history', Lang::t('ui.tb.file.save_older'), Lang::t('ui.tb.file.save_older.title')],   // 0.11 DC.27: a copy for 0.10 and older (Save writes the large ids)
        ['restore-points', 'bookmark-star', Lang::t('ui.tb.file.restore_points'), Lang::t('ui.tb.file.restore_points.title')],   // 0.14 MW.357
        ['revert-saved', 'arrow-counterclockwise', Lang::t('ui.tb.file.revert_saved'), Lang::t('ui.tb.file.revert_saved.title')],   // 0.14 MW.357
        ['close', 'x-square', Lang::t('ui.tb.file.close'), Lang::t('ui.tb.file.close.title')],   // 0.12 FX.666 (m-1711)
        ['std-part', 'nut', Lang::t('ui.tb.file.std_part'), Lang::t('ui.tb.file.std_part.title')],
        ['code-part', 'upc-scan', Lang::t('ui.tb.file.code_part'), Lang::t('ui.tb.file.code_part.title')],   // 0.14 MW.454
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
        ['view-actual', 'aspect-ratio', Lang::t('input.cmd.view.actual-size'), Lang::t('actualsize.hint')],   // MW.1220
        ['view-normal', 'bullseye', Lang::t('ui.tb.view.view_normal'), Lang::t('ui.tb.view.view_normal.title')],
        ['code-view', 'code-slash', Lang::t('codeview.cmd'), Lang::t('codeview.cmd.title')],   // 0.16 MW.936
    ],
    'Sketch' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['sketch', 'pencil-square', Lang::t('ui.tb.sketch.sketch'), Lang::t('ui.tb.sketch.sketch.title')],
        ['sketch3d', 'bounding-box-circles', Lang::t('s3d.cmd'), Lang::t('s3d.cmd.title')],   // 0.16 MW.1469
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
        ['reblend', 'app', Lang::t('ui.tb.features.reblend'), Lang::t('ui.tb.features.reblend.title')],   /* 0.16 MW.1353 */
        ['cornerrelief', 'record-circle', Lang::t('ui.tb.features.cornerrelief'), Lang::t('ui.tb.features.cornerrelief.title')],   /* 0.13 MW.19 */
        ['pick-done', 'check2-square', Lang::t('ui.tb.features.pick_done'), Lang::t('ui.tb.features.pick_done.title')],
    ],
    'Drawing' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['drawing', 'easel', Lang::t('ui.tb.drawing.drawing'), Lang::t('ui.tb.drawing.drawing.title')],
        ['drawing-onestep', 'magic', Lang::t('ui.tb.drawing.onestep'), Lang::t('ui.tb.drawing.onestep.title')],   /* 0.14 MW.252 */
        ['drawing-file-new', 'file-earmark-richtext', Lang::t('ui.tb.drawing.file_new'), Lang::t('ui.tb.drawing.file_new.title')],   /* MW.1433 */
        ['drawing-file-out', 'box-arrow-up-right', Lang::t('ui.tb.drawing.file_out'), Lang::t('ui.tb.drawing.file_out.title')],
        ['drawing-file-in', 'box-arrow-in-down-left', Lang::t('ui.tb.drawing.file_in'), Lang::t('ui.tb.drawing.file_in.title')],
        ['drawing-shop', 'journal-text', Lang::t('ui.tb.drawing.shop'), Lang::t('ui.tb.drawing.shop.title')],   /* 0.17 FX.1325 */
        ['dr-checkexport', 'patch-check', Lang::t('draw.stamp.cmd'), Lang::t('draw.stamp.cmd.title')],   /* 0.14 MW.304 */
        ['dr-datum', 'triangle', Lang::t('ui.tb.drawing.dr_datum'), Lang::t('ui.tb.drawing.dr_datum.title')],
        ['dr-fcf', 'border-outer', Lang::t('ui.tb.drawing.dr_fcf'), Lang::t('ui.tb.drawing.dr_fcf.title')],
        ['dr-finish', 'check2', Lang::t('ui.tb.drawing.dr_finish'), Lang::t('ui.tb.drawing.dr_finish.title')],
        ['dr-edge', 'arrow-return-right', Lang::t('ui.tb.drawing.dr_edge'), Lang::t('ui.tb.drawing.dr_edge.title')],   /* MW.726 */
        ['dr-detail', 'zoom-in', Lang::t('ui.tb.drawing.dr_detail'), Lang::t('ui.tb.drawing.dr_detail.title')],
        ['dr-print', 'printer', Lang::t('ui.tb.drawing.dr_print'), Lang::t('ui.tb.drawing.dr_print.title')],   /* MW.1011 */
        ['dr-pdf', 'file-earmark-pdf', Lang::t('ui.tb.drawing.dr_pdf'), Lang::t('ui.tb.drawing.dr_pdf.title')],
        ['dr-svg', 'filetype-svg', Lang::t('ui.tb.drawing.dr_svg'), Lang::t('ui.tb.drawing.dr_svg.title')],   /* 0.14 MW.167 */
        ['dr-dxf', 'file-earmark-ruled', Lang::t('ui.tb.drawing.dr_dxf'), Lang::t('ui.tb.drawing.dr_dxf.title')],
        ['dr-dwg', 'file-earmark-binary', Lang::t('ui.tb.drawing.dr_dwg'), Lang::t('ui.tb.drawing.dr_dwg.title')],
        ['dr-back', 'box-arrow-left', Lang::t('ui.tb.drawing.dr_back'), Lang::t('ui.tb.drawing.dr_back.title')],
    ],
    'Assembly' => [   // i18n-ignore: the group's key (also its aria-label, which the shell's toolbar arrangement saves); the visible name is ui.tb.group.*
        ['asm-new', 'boxes', Lang::t('ui.tb.assembly.asm_new'), Lang::t('ui.tb.assembly.asm_new.title')],
        ['asm-back', 'box-arrow-in-left', Lang::t('ui.tb.assembly.asm_back'), Lang::t('ui.tb.assembly.asm_back.title')],
        ['asm-insert-copy', 'plus-square', Lang::t('ui.tb.assembly.asm_insert_copy'), Lang::t('ui.tb.assembly.asm_insert_copy.title')],
        ['asm-insert-file', 'box-arrow-in-down', Lang::t('ui.tb.assembly.asm_insert_file'), Lang::t('ui.tb.assembly.asm_insert_file.title')],
        ['asm-insert-sub', 'diagram-3', Lang::t('ui.tb.assembly.asm_insert_sub'), Lang::t('ui.tb.assembly.asm_insert_sub.title')],   // ORS4.4
        ['asm-insert-gen', 'braces', Lang::has('mw1669.cmd') ? Lang::t('mw1669.cmd') : 'Generated sub-assembly', Lang::has('mw1669.cmd.title') ? Lang::t('mw1669.cmd.title') : 'Generated sub-assembly: a script builds its parts and joints from a few values'],   // 0.16 MW.1669   // i18n-ignore: English until the keys are in lang/en.json
        ['asm-place', 'bullseye', Lang::t('ui.tb.assembly.asm_place'), Lang::t('ui.tb.assembly.asm_place.title')],   // 0.14 MW.281
        ['asm-joint', 'link-45deg', Lang::t('ui.tb.assembly.asm_joint'), Lang::t('ui.tb.assembly.asm_joint.title')],
        ['asm-tangent', 'record-circle', Lang::t('ui.tb.assembly.asm_tangent'), Lang::t('ui.tb.assembly.asm_tangent.title')],   // MW.82
        ['asm-center', 'distribute-horizontal', Lang::t('ui.tb.assembly.asm_center'), Lang::t('ui.tb.assembly.asm_center.title')],   // 0.14 MW.395
        ['asm-frames', 'bounding-box-circles', Lang::t('ui.tb.assembly.asm_frames'), Lang::t('ui.tb.assembly.asm_frames.title')],   // MW.781
        ['asm-group', 'lock', Lang::t('ui.tb.assembly.asm_group'), Lang::t('ui.tb.assembly.asm_group.title')],   // 0.14 MW.366
        ['asm-couple', 'gear', Lang::t('ui.tb.assembly.asm_couple'), Lang::t('ui.tb.assembly.asm_couple.title')],   // ORS4.4
        ['asm-fasten', 'nut', Lang::t('ui.tb.assembly.asm_fasten'), Lang::t('ui.tb.assembly.asm_fasten.title')],   // ORS4.16
        ['asm-cut', 'scissors', Lang::t('ui.tb.assembly.asm_cut'), Lang::t('ui.tb.assembly.asm_cut.title')],   // MW.782
        ['asm-mount', 'box-arrow-in-down', Lang::t('ui.tb.assembly.asm_mount'), Lang::t('ui.tb.assembly.asm_mount.title')],   // MW.1082
        ['asm-check', 'exclamation-diamond', Lang::t('ui.tb.assembly.asm_check'), Lang::t('ui.tb.assembly.asm_check.title')],
        ['asm-clearance', 'arrows-collapse-vertical', Lang::t('ui.tb.assembly.asm_clearance'), Lang::t('ui.tb.assembly.asm_clearance.title')],   // 0.14 MW.174
        ['asm-near', 'bullseye', Lang::t('ui.tb.assembly.asm_near'), Lang::t('ui.tb.assembly.asm_near.title')],   // 0.16 MW.1196
        ['asm-socket-reach', 'wrench', Lang::t('ui.tb.assembly.asm_socket_reach'), Lang::t('ui.tb.assembly.asm_socket_reach.title')],   // 0.14 MW.121
        ['asm-stackup', 'rulers', Lang::t('ui.tb.assembly.asm_stackup'), Lang::t('ui.tb.assembly.asm_stackup.title')],
        ['asm-motion', 'speedometer2', Lang::t('ui.tb.assembly.asm_motion'), Lang::t('ui.tb.assembly.asm_motion.title')],
        ['asm-contact', 'layers-half', Lang::t('ui.tb.assembly.asm_contact'), Lang::t('ui.tb.assembly.asm_contact.title')],
        ['asm-slow', 'hourglass-split', Lang::t('ui.tb.assembly.asm_slow'), Lang::t('ui.tb.assembly.asm_slow.title')],   // 0.13 MW.119
        ['asm-simplify', 'box-seam', Lang::t('ui.tb.assembly.asm_simplify'), Lang::t('ui.tb.assembly.asm_simplify.title')],   // 0.14 MW.154
        ['asm-envelope', 'bounding-box-circles', Lang::t('ui.tb.assembly.asm_envelope'), Lang::t('ui.tb.assembly.asm_envelope.title')],   // 0.15 MW.632
        ['asm-fasteners', 'nut-fill', Lang::t('ui.tb.assembly.asm_fasteners'), Lang::t('ui.tb.assembly.asm_fasteners.title')],   // 0.14 MW.142
        ['asm-stacks', 'layers', Lang::t('ui.tb.assembly.asm_stacks'), Lang::t('ui.tb.assembly.asm_stacks.title')],   // 0.15 MW.747
        ['asm-edit', 'pencil', Lang::t('ui.tb.assembly.asm_edit'), Lang::t('ui.tb.assembly.asm_edit.title')],
        ['asm-close', 'x-square', Lang::t('ui.tb.assembly.asm_close'), Lang::t('ui.tb.assembly.asm_close.title')],
    ],
];
?>
<main id="main" class="pc" data-partcraft
      data-pdf-worker="<?= e($__manifest['pdfWorker'] ?? '') ?>"
      data-pdf-cmaps="<?= e($__manifest['pdfCmaps'] ?? '') ?>"
      data-pdf-fonts="<?= e($__manifest['pdfFonts'] ?? '') ?>"
      data-pdf-wasm="<?= e($__manifest['pdfWasm'] ?? '') ?>"
      data-pdf-icc="<?= e($__manifest['pdfIcc'] ?? '') ?>">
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
                    ['pointpattern', 'grid-3x3-gap', Lang::t('ui.tb.fmore.pointpattern'), Lang::t('ui.tb.fmore.pointpattern.title')],   /* 0.15 MW.783: Point pattern had no menu entry */
                    ['sketch-photo', 'image', Lang::t('ui.tb.fmore.sketch_photo'), Lang::t('ui.tb.fmore.sketch_photo.title')],
                    ['sketch-magnet', 'magnet', Lang::t('ui.tb.fmore.sketch_magnet'), Lang::t('ui.tb.fmore.sketch_magnet.title')],   /* 0.8 SG.7+ */
                    ['sketch-estatic', 'lightning-charge', Lang::t('ui.tb.fmore.sketch_estatic'), Lang::t('ui.tb.fmore.sketch_estatic.title')],   /* 0.14 MW.429 */
                    'ui.tb.fmore.h.shapes',
                    ['shape-box', 'box', Lang::t('ui.tb.fmore.shape_box'), Lang::t('ui.tb.fmore.shape_box.title')],   /* 0.13 MW.17 */
                    ['shape-cylinder', 'database', Lang::t('ui.tb.fmore.shape_cylinder'), Lang::t('ui.tb.fmore.shape_cylinder.title')],   /* 0.13 MW.17 */
                    ['shape-cone', 'triangle', Lang::t('ui.tb.fmore.shape_cone'), Lang::t('ui.tb.fmore.shape_cone.title')],   /* 0.13 MW.17 */
                    ['shape-sphere', 'globe', Lang::t('ui.tb.fmore.shape_sphere'), Lang::t('ui.tb.fmore.shape_sphere.title')],   /* 0.13 MW.17 */
                    ['shape-torus', 'record-circle', Lang::t('ui.tb.fmore.shape_torus'), Lang::t('ui.tb.fmore.shape_torus.title')],   /* 0.13 MW.17 */
                    ['shape-tube', 'circle', Lang::t('ui.tb.fmore.shape_tube'), Lang::t('ui.tb.fmore.shape_tube.title')],   /* 0.14 MW.166 */
                    ['shape-pyramid', 'triangle', Lang::t('ui.tb.fmore.shape_pyramid'), Lang::t('ui.tb.fmore.shape_pyramid.title')],   /* 0.14 MW.166 */
                    ['shape-wedge', 'triangle-half', Lang::t('ui.tb.fmore.shape_wedge'), Lang::t('ui.tb.fmore.shape_wedge.title')],   /* 0.14 MW.166 */
                    ['shape-ellipsoid', 'egg', Lang::t('ui.tb.fmore.shape_ellipsoid'), Lang::t('ui.tb.fmore.shape_ellipsoid.title')],   /* 0.14 MW.166 */
                    ['shape-dome', 'globe', Lang::t('ui.tb.fmore.shape_dome'), Lang::t('ui.tb.fmore.shape_dome.title')],   /* 0.16 MW.1138 */
                    'ui.tb.fmore.h.boxlid',
                    ['boxlid-sizes', 'box-seam', Lang::t('ui.tb.fmore.boxlid_sizes'), Lang::t('ui.tb.fmore.boxlid_sizes.title')],   /* 0.13 MW.21 */
                    ['boxlid-opening', 'box-arrow-in-down', Lang::t('ui.tb.fmore.boxlid_opening'), Lang::t('ui.tb.fmore.boxlid_opening.title')],   /* 0.13 MW.21 */
                    ['lipgroove', 'front', Lang::t('ui.tb.fmore.lipgroove'), Lang::t('ui.tb.fmore.lipgroove.title')],   /* 0.14 MW.148 */
                    ['tabslot', 'layout-split', Lang::t('ui.tb.fmore.tabslot'), Lang::t('ui.tb.fmore.tabslot.title')],   /* 0.15 MW.753 */
                    ['cutter', 'scissors', Lang::t('ui.tb.fmore.cutter'), Lang::t('ui.tb.fmore.cutter.title')],   /* 0.13 MW.56 */
                    'ui.tb.fmore.h.hardware',
                    ['keep-place-hardware', 'pin-angle', Lang::t('ui.tb.fmore.keep_place'), Lang::t('ui.tb.fmore.keep_place.title')],   /* 0.15 MW.468: a tick */
                    ['hardware-standoff', 'tools', Lang::t('ui.tb.fmore.hardware_standoff'), Lang::t('ui.tb.fmore.hardware_standoff.title')],   /* 0.13 MW.30 */
                    ['hardware-clip', 'paperclip', Lang::t('ui.tb.fmore.hardware_clip'), Lang::t('ui.tb.fmore.hardware_clip.title')],   /* 0.13 MW.30 */
                    ['hardware-hinge', 'door-open', Lang::t('ui.tb.fmore.hardware_hinge'), Lang::t('ui.tb.fmore.hardware_hinge.title')],   /* 0.13 MW.30 */
                    ['hardware-knob', 'dice-1', Lang::t('ui.tb.fmore.hardware_knob'), Lang::t('ui.tb.fmore.hardware_knob.title')],   /* 0.13 MW.91 */
                    ['hardware-bracket', 'bounding-box-circles', Lang::t('ui.tb.fmore.hardware_bracket'), Lang::t('ui.tb.fmore.hardware_bracket.title')],   /* 0.13 MW.92 */
                    ['hardware-hook', 'arrow-return-right', Lang::t('ui.tb.fmore.hardware_hook'), Lang::t('ui.tb.fmore.hardware_hook.title')],   /* 0.13 MW.93 */
                    ['hardware-bearing', 'record-circle-fill', Lang::t('ui.tb.fmore.hardware_bearing'), Lang::t('ui.tb.fmore.hardware_bearing.title')],   /* 0.14 MW.138 */
                    ['hardware-plainbearing', 'record-circle', Lang::t('ui.tb.fmore.hardware_plainbearing'), Lang::t('ui.tb.fmore.hardware_plainbearing.title')],   /* 0.16 MW.1271 */
                    ['hardware-pulley', 'disc', Lang::t('ui.tb.fmore.hardware_pulley'), Lang::t('ui.tb.fmore.hardware_pulley.title')],   /* 0.15 MW.774 */
                    ['hardware-spline', 'asterisk', Lang::t('ui.tb.fmore.hardware_spline'), Lang::t('ui.tb.fmore.hardware_spline.title')],   /* 0.14 MW.138 */
                    ['hardware-cableclip', 'usb-plug', Lang::t('ui.tb.fmore.hardware_cableclip'), Lang::t('ui.tb.fmore.hardware_cableclip.title')],   /* 0.14 MW.187 */
                    ['hardware-magnetpocket', 'magnet', Lang::t('ui.tb.fmore.hardware_magnetpocket'), Lang::t('ui.tb.fmore.hardware_magnetpocket.title')],   /* 0.14 MW.187 */
                    ['hardware-nfcpocket', 'broadcast', Lang::t('ui.tb.fmore.hardware_nfcpocket'), Lang::t('ui.tb.fmore.hardware_nfcpocket.title')],   /* 0.15 MW.671 */
                    ['hardware-spring', 'bezier', Lang::t('ui.tb.fmore.hardware_spring'), Lang::t('ui.tb.fmore.hardware_spring.title')],   /* 0.15 MW.677 */
                    ['hardware-honeypanel', 'hexagon', Lang::t('ui.tb.fmore.hardware_honeypanel'), Lang::t('ui.tb.fmore.hardware_honeypanel.title')],   /* 0.14 MW.187 */
                    ['hardware-openbox', 'box', Lang::t('ui.tb.fmore.hardware_openbox'), Lang::t('ui.tb.fmore.hardware_openbox.title')],   /* 0.14 MW.187 */
                    ['hardware-drawerbox', 'inbox', Lang::has('ui.tb.fmore.hardware_drawerbox') ? Lang::t('ui.tb.fmore.hardware_drawerbox') : 'Drawer box', Lang::has('ui.tb.fmore.hardware_drawerbox.title') ? Lang::t('ui.tb.fmore.hardware_drawerbox.title') : 'Drawer box: a box open at the front with a drawer that runs on rails, with a choice of front and pull'],   /* 0.16 MW.1596 */   // i18n-ignore: English until the keys are in lang/en.json
                    ['hardware-tray', 'grid-1x2', Lang::has('ui.tb.fmore.hardware_tray') ? Lang::t('ui.tb.fmore.hardware_tray') : 'Insert tray', Lang::has('ui.tb.fmore.hardware_tray.title') ? Lang::t('ui.tb.fmore.hardware_tray.title') : 'Insert tray: a loose tray that drops into an open box, a box with a lid, a drawer or a hollowed body with a flat rim'],   /* 0.16 MW.1728 */   // i18n-ignore: English until the keys are in lang/en.json
                    ['hardware-adapter', 'funnel', Lang::has('ui.tb.fmore.hardware_adapter') ? Lang::t('ui.tb.fmore.hardware_adapter') : 'Adapter', Lang::has('ui.tb.fmore.hardware_adapter.title') ? Lang::t('ui.tb.fmore.hardware_adapter.title') : 'Adapter: a hollow piece from one outline to another (round, rectangle or polygon), with a straight collar at each end'],   /* 0.16 MW.1627 */
                    ['hardware-clamp', 'circle', Lang::t('ui.tb.fmore.hardware_clamp'), Lang::t('ui.tb.fmore.hardware_clamp.title')],   /* 0.14 MW.459 */
                    ['hardware-handle', 'bag', Lang::t('ui.tb.fmore.hardware_handle'), Lang::t('ui.tb.fmore.hardware_handle.title')],
                    ['hardware-seatpad', 'bullseye', Lang::t('ui.tb.fmore.hardware_seatpad'), Lang::t('ui.tb.fmore.hardware_seatpad.title')],   /* 0.14 MW.525 */
                    ['hardware-cablechannel', 'distribute-horizontal', Lang::t('ui.tb.fmore.hardware_cablechannel'), Lang::t('ui.tb.fmore.hardware_cablechannel.title')],   /* 0.15 MW.650 */
                    ['hardware-cablechain', 'link-45deg', Lang::t('ui.tb.fmore.hardware_cablechain'), Lang::t('ui.tb.fmore.hardware_cablechain.title')],
                    ['hardware-fanmount', 'fan', Lang::t('ui.tb.fmore.hardware_fanmount'), Lang::t('ui.tb.fmore.hardware_fanmount.title')],   /* 0.15 MW.646 */
                    ['hardware-fanblank', 'square-fill', Lang::t('ui.tb.fmore.hardware_fanblank'), Lang::t('ui.tb.fmore.hardware_fanblank.title')],   /* 0.15 MW.646 */
                    ['hardware-monitorplate', 'display', Lang::t('ui.tb.fmore.hardware_monitorplate'), Lang::t('ui.tb.fmore.hardware_monitorplate.title')],   /* 0.15 MW.646 */
                    ['hardware-keyhole', 'key', Lang::t('ui.tb.fmore.hardware_keyhole'), Lang::t('ui.tb.fmore.hardware_keyhole.title')],   /* 0.15 MW.645 */
                    ['hardware-cleat', 'layers-half', Lang::t('ui.tb.fmore.hardware_cleat'), Lang::t('ui.tb.fmore.hardware_cleat.title')],   /* 0.15 MW.645 */
                    ['hardware-adhesive', 'bandaid', Lang::t('ui.tb.fmore.hardware_adhesive'), Lang::t('ui.tb.fmore.hardware_adhesive.title')],   /* 0.15 MW.645 */
                    ['hardware-zipslot', 'link-45deg', Lang::t('ui.tb.fmore.hardware_zipslot'), Lang::t('ui.tb.fmore.hardware_zipslot.title')],   /* 0.15 MW.645 */
                    ['hardware-zipanchor', 'pin-angle', Lang::t('ui.tb.fmore.hardware_zipanchor'), Lang::t('ui.tb.fmore.hardware_zipanchor.title')],   /* 0.15 MW.645 */
                    ['hardware-boardpegs', 'grid-3x3-gap', Lang::t('ui.tb.fmore.hardware_boardpegs'), Lang::t('ui.tb.fmore.hardware_boardpegs.title')],   /* 0.15 MW.794 */
                    ['hardware-boardjoiner', 'layout-split', Lang::t('ui.tb.fmore.hardware_boardjoiner'), Lang::t('ui.tb.fmore.hardware_boardjoiner.title')],   /* 0.15 MW.805 */
                    ['hardware-boardpanel', 'grid-3x3', Lang::t('ui.tb.fmore.hardware_boardpanel'), Lang::t('ui.tb.fmore.hardware_boardpanel.title')],   /* 0.15 */
                    ['hardware-slotback', 'grid-3x2-gap', Lang::t('ui.tb.fmore.hardware_slotback'), Lang::t('ui.tb.fmore.hardware_slotback.title')],   /* 0.16 */
                    ['hardware-wallpeg', 'pin', Lang::t('ui.tb.fmore.hardware_wallpeg'), Lang::t('ui.tb.fmore.hardware_wallpeg.title')],   /* 0.16 */
                    ['hardware-slotpeg', 'plug', Lang::has('ui.tb.fmore.hardware_slotpeg') ? Lang::t('ui.tb.fmore.hardware_slotpeg') : 'Slot peg', Lang::has('ui.tb.fmore.hardware_slotpeg.title') ? Lang::t('ui.tb.fmore.hardware_slotpeg.title') : 'Slot peg: a plug with springy legs that clicks into one slot of a slotted board, with a peg, a hook or nothing in front'],   /* 0.16 MW.1591 */   // i18n-ignore: English until the keys are in lang/en.json
                    'ui.tb.fmore.h.gears',
                    ['gear-spur', 'gear', Lang::t('ui.tb.fmore.gear_spur'), Lang::t('ui.tb.fmore.gear_spur.title')],   /* 0.13 MW.18 */
                    ['gear-helical', 'gear-wide', Lang::t('ui.tb.fmore.gear_helical'), Lang::t('ui.tb.fmore.gear_helical.title')],   /* 0.13 MW.18 */
                    ['gear-herringbone', 'gear-wide-connected', Lang::t('ui.tb.fmore.gear_herringbone'), Lang::t('ui.tb.fmore.gear_herringbone.title')],   /* 0.13 MW.18 */
                    ['gear-ring', 'record-circle', Lang::t('ui.tb.fmore.gear_ring'), Lang::t('ui.tb.fmore.gear_ring.title')],   /* 0.13 MW.18 */
                    ['gear-rack', 'distribute-horizontal', Lang::t('ui.tb.fmore.gear_rack'), Lang::t('ui.tb.fmore.gear_rack.title')],   /* 0.13 MW.18 */
                    ['gear-ratchet', 'gear-wide', Lang::t('ui.tb.fmore.gear_ratchet'), Lang::t('ui.tb.fmore.gear_ratchet.title')],   /* MW.903 */
                    'ui.tb.fmore.h.edges',
                    ['edgeprofile', 'bezier2', Lang::t('ui.tb.fmore.edgeprofile'), Lang::t('ui.tb.fmore.edgeprofile.title')],   /* 0.15 MW.335 */
                    ['knurl', 'border-all', Lang::t('ui.tb.fmore.knurl'), Lang::t('ui.tb.fmore.knurl.title')],   /* 0.13 MW.18 */
                    'ui.tb.fmore.h.kerfbend',
                    ['kerfbend', 'distribute-horizontal', Lang::t('ui.tb.fmore.kerfbend'), Lang::t('ui.tb.fmore.kerfbend.title')],   /* 0.14 MW.184 */
                    'ui.tb.fmore.h.cellgrid',
                    ['cellgrid', 'grid-3x3', Lang::t('ui.tb.fmore.cellgrid'), Lang::t('ui.tb.fmore.cellgrid.title')],   /* 0.13 MW.27 */
                    'ui.tb.fmore.h.emboss',
                    ['emboss', 'fonts', Lang::t('ui.tb.fmore.emboss'), Lang::t('ui.tb.fmore.emboss.title')],   /* 0.13 ORS4.26 */
                    'ui.tb.fmore.h.qrcode',
                    ['qrcode', 'qr-code', Lang::t('ui.tb.fmore.qrcode'), Lang::t('ui.tb.fmore.qrcode.title')],   /* 0.15 MW.648 */
                    'ui.tb.fmore.h.braille',
                    ['braille', 'grid-3x2-gap', Lang::t('ui.tb.fmore.braille'), Lang::t('ui.tb.fmore.braille.title')],   /* 0.16 MW.1234 */
                    'ui.tb.fmore.h.dome',
                    ['dome', 'brightness-alt-high', Lang::t('ui.tb.fmore.dome'), Lang::t('ui.tb.fmore.dome.title')],   /* 0.13 MW.43 */
                    'ui.tb.fmore.h.deform',
                    ['deform', 'hourglass-split', Lang::t('ui.tb.fmore.deform'), Lang::t('ui.tb.fmore.deform.title')],   /* 0.14 MW.288 */
                    'ui.tb.fmore.h.scaleface',
                    ['scaleface', 'arrows-angle-contract', Lang::t('ui.tb.fmore.scaleface'), Lang::t('ui.tb.fmore.scaleface.title2')],   /* 0.14 MW.400 */
                    'ui.tb.fmore.h.moveface',
                    ['moveface', 'arrows-move', Lang::t('ui.tb.fmore.moveface'), Lang::t('ui.tb.fmore.moveface.title')],   /* 0.15 MW.790 */
                    'ui.tb.fmore.h.splitface',
                    ['splitface', 'layout-split', Lang::t('ui.tb.fmore.splitface'), Lang::t('ui.tb.fmore.splitface.title')],   /* 0.15 MW.820 */
                    'ui.tb.fmore.h.offsetface',
                    ['offsetface', 'box-arrow-up', Lang::t('ui.tb.fmore.offsetface'), Lang::t('ui.tb.fmore.offsetface.title')],   /* 0.15 ORS4.27 */
                    ['mergefaces', 'union', Lang::t('ui.tb.fmore.mergefaces'), Lang::t('ui.tb.fmore.mergefaces.title')],
                    ['removeedge', 'eraser', Lang::t('ui.tb.fmore.removeedge'), Lang::t('ui.tb.fmore.removeedge.title')],   /* 0.16 MW.1393 */
                    'ui.tb.fmore.h.midsurface',
                    ['midsurface', 'layers-half', Lang::t('ui.tb.fmore.midsurface'), Lang::t('ui.tb.fmore.midsurface.title')],   /* 0.16 MW.1328 */
                    'ui.tb.fmore.h.resizehole',
                    ['resizehole', 'circle', Lang::t('ui.tb.fmore.resizehole'), Lang::t('ui.tb.fmore.resizehole.title')],   /* 0.15 MW.811 */
                    'ui.tb.fmore.h.outlines',
                    ['outlines', 'bounding-box-circles', Lang::t('ui.tb.fmore.outlines'), Lang::t('ui.tb.fmore.outlines.title')],   /* 0.14 MW.387 */
                    'ui.tb.fmore.h.reference',
                    ['plane', 'square-half', Lang::t('ui.tb.fmore.plane'), Lang::t('ui.tb.fmore.plane.title')],
                    ['axis', 'arrows-vertical', Lang::t('ui.tb.fmore.axis'), Lang::t('ui.tb.fmore.axis.title')],
                    ['point', 'crosshair', Lang::t('ui.tb.fmore.point'), Lang::t('ui.tb.fmore.point.title')],
                    ['points-table', 'table', Lang::t('ui.tb.fmore.points_table'), Lang::t('ui.tb.fmore.points_table.title')],   /* 0.15 MW.738 */
                    ['named-spot', 'flag', Lang::t('ui.tb.fmore.named_spot'), Lang::t('ui.tb.fmore.named_spot.title')],   /* 0.14 MW.270 */
                    ['connector', 'plugin', Lang::t('ui.tb.fmore.connector'), Lang::t('ui.tb.fmore.connector.title')],   /* 0.14 MW.370 */
                    ['helix', 'tornado', Lang::t('ui.tb.fmore.helix'), Lang::t('ui.tb.fmore.helix.title')],   /* 0.13 MW.2 */
                    'ui.tb.fmore.h.sweep',
                    ['sweep', 'bezier2', Lang::t('ui.tb.fmore.sweep'), Lang::t('ui.tb.fmore.sweep.title')],
                    ['toolgroove', 'tools', Lang::t('ui.tb.fmore.toolgroove'), Lang::t('ui.tb.fmore.toolgroove.title')],   /* MW.1530 */
                    ['pipe', 'sign-turn-right', Lang::t('ui.tb.fmore.pipe'), Lang::t('ui.tb.fmore.pipe.title')],   /* 0.14 MW.243 */
                    ['coil', 'hurricane', Lang::t('ui.tb.fmore.coil'), Lang::t('ui.tb.fmore.coil.title')],   /* 0.13 MW.2 */
                    ['loft', 'layers', Lang::t('ui.tb.fmore.loft'), Lang::t('ui.tb.fmore.loft.title')],
                    ['draft', 'triangle-half', Lang::t('ui.tb.fmore.draft'), Lang::t('ui.tb.fmore.draft.title')],
                    'ui.tb.fmore.h.bodies',
                    ['combine', 'union', Lang::t('ui.tb.fmore.combine'), Lang::t('ui.tb.fmore.combine.title')],
                    ['offsetbody', 'arrows-angle-expand', Lang::t('ui.tb.fmore.offsetbody'), Lang::t('ui.tb.fmore.offsetbody.title')],   /* 0.15 */
                    ['slidepocket', 'box-arrow-in-right', Lang::t('ui.tb.fmore.slidepocket'), Lang::t('ui.tb.fmore.slidepocket.title')],   /* 0.15 MW.735 */
                    ['movebody', 'arrows-move', Lang::t('ui.tb.fmore.movebody'), Lang::t('ui.tb.fmore.movebody.title')],
                    ['scalebody', 'aspect-ratio', Lang::t('ui.tb.fmore.scalebody'), Lang::t('ui.tb.fmore.scalebody.title')],
                    ['pathpattern', 'bezier', Lang::t('ui.tb.fmore.pathpattern'), Lang::t('ui.tb.fmore.pathpattern.title')],
                    ['split', 'layout-split', Lang::t('ui.tb.fmore.split'), Lang::t('ui.tb.fmore.split.title')],   /* 0.13 MW.16 */
                    ['separate', 'columns-gap', Lang::t('ui.tb.fmore.separate'), Lang::t('ui.tb.fmore.separate.title')],   /* 0.16 MW.1207 */
                    ['removebody', 'eraser', Lang::t('ui.tb.fmore.removebody'), Lang::t('ui.tb.fmore.removebody.title')],   /* 0.13 ORS4.28 */
                    ['envelope', 'bounding-box', Lang::t('ui.tb.fmore.envelope'), Lang::t('ui.tb.fmore.envelope.title')],   /* 0.13 ORS4.28 */
                    ['cells', 'grid-1x2', Lang::t('ui.tb.fmore.cells'), Lang::t('ui.tb.fmore.cells.title')],
                    ['boundaryfill', 'bounding-box-circles', Lang::t('ui.tb.fmore.boundaryfill'), Lang::t('ui.tb.fmore.boundaryfill.title')],   /* 0.15 */
                    ['web', 'diagram-2', Lang::t('ui.tb.fmore.web'), Lang::t('ui.tb.fmore.web.title')],
                    ['panels', 'layers', Lang::t('ui.tb.fmore.panels'), Lang::t('ui.tb.fmore.panels.title')],   /* 0.14 MW.427 */
                    ['weld', 'lightning', Lang::t('ui.tb.fmore.weld'), Lang::t('ui.tb.fmore.weld.title')],   /* 0.15 */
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
                  <button type="button" <?= $__m[0] === 'keep-place-hardware' ? 'role="menuitemcheckbox" aria-checked="false"' : 'role="menuitem"' ?> data-cmd="<?= e($__m[0]) ?>" title="<?= e($__m[3]) ?>"><i class="bi bi-<?= e($__m[1]) ?>" aria-hidden="true"></i> <?= e($__m[2]) ?></button><?php /* i18n-ignore: $__m holds Lang::t() texts */ ?>
                <?php endforeach; ?>
                <?php foreach (['ui.tb.fmore.h.details', ['rib', 'triangle', 'rib.menu'], ['thread', 'nut', 'thread.menu'], ['member', 'bounding-box', 'weld.menu'], ['generated', 'cpu', 'gb.menu'], 'ui.tb.fmore.h.sheet', ['sheetbase', 'file-earmark', 'sheet.menu.base_mesh'], ['sheetloft', 'funnel', 'sheet.menu.loft'], ['sheetflange', 'arrow-90deg-up', 'sheet.menu.flange_mesh'], ['sheetcontour', 'bezier2', 'sheet.menu.contour'], ['sheetroll', 'arrow-clockwise', 'sheet.menu.roll'], ['sheetmiter', 'bounding-box-circles', 'sheet.menu.miter'], ['sheethem', 'arrow-return-left', 'sheet.menu.hem'], ['sheetjog', 'bar-chart-steps', 'sheet.menu.jog'], ['sheetbend', 'slash-lg', 'sheet.menu.bend'], ['sheetcorner', 'border-outer', 'sheet.menu.corner'], ['sheetseam', 'bounding-box', 'sheet.menu.seam'], ['sheetjoin', 'sign-turn-right', 'sheet.menu.join'], ['sheetrip', 'scissors', 'sheet.menu.rip'], ['sheetform', 'record-circle', 'sheet.menu.form'], ['sheetgusset', 'triangle', 'sheet.menu.gusset'], ['sheetconvert', 'arrow-left-right', 'sheet.menu.convert_round'], ['sheetflatcut', 'slash-circle', 'sheet.menu.flatcut'], ['sheetprojcut', 'box-arrow-in-down', 'sheet.menu.projcut'], ['perforate', 'grid-3x3-gap', 'sheet.menu.perforate'], ['sheet-check', 'clipboard-check', 'sheet.menu.check']] as $__m): ?>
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
                <?php foreach ([['dr-from3d', 'box', 'mw674.menu.from3d'], null, ['dr-section', 'layout-split', 'draw.menu.section'], ['dr-asection', 'chevron-compact-down', 'draw.menu.asection'], ['dr-ssection', 'bar-chart-steps', 'draw.menu.ssection'], ['dr-rsection', 'plus-square', 'draw.menu.rsection'], ['dr-vsection', 'arrow-clockwise', 'draw.menu.vsection'], ['dr-aux', 'arrow-up-right-square', 'draw.menu.aux'], ['dr-breakout', 'circle-half', 'draw.menu.breakout'], ['dr-breakrect', 'bounding-box', 'draw.menu.breakrect'], ['dr-breakpoly', 'bezier2', 'draw.menu.breakpoly'], ['dr-break', 'arrows-collapse-vertical', 'draw.menu.break'], null, ['dr-flat', 'bounding-box-circles', 'draw.menu.flat'], ['dr-addsheet', 'file-earmark-plus', 'draw.menu.addsheet']] as $__m): ?>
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
                <?php foreach ([['dim', 'rulers'], ['dimh', 'arrows'], ['dimv', 'arrows-vertical'], ['dimaligned', 'arrows-angle-expand'], ['dimangle', 'chevron-left'], ['dimradius', 'record-circle'], ['dimdiameter', 'slash-circle'], ['dimchain', 'link-45deg'], ['dimbaseline', 'bar-chart-steps'], ['dimordinate', 'list-ol'], null, ['callout', 'chat-left-text'], ['centremark', 'plus-circle'], ['centreline', 'distribute-horizontal'], ['boltcircle', 'nut'], 'draw.dim.menu.h.auto', ['modeldims', 'box-arrow-in-down'], ['autocallouts', 'chat-square-dots'], ['automarks', 'plus-square-dotted'], ['tidy', 'align-bottom'], 'draw.dim.menu.h.follow', ['checkdrawing', 'clipboard-check'], ['updatedrawing', 'arrow-repeat'], ['replacemodel', 'arrow-left-right']] as $__m): ?>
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
                    ['select-all', Lang::t('ui.tb.editmenu.select_all'), 'Ctrl+A'], ['select-parallel', Lang::t('ui.tb.editmenu.select_parallel'), ''], ['select-by-rule', Lang::t('ui.tb.editmenu.select_by_rule'), ''], ['select-tangent', Lang::t('ui.tb.editmenu.select_tangent'), ''], ['select-loop', Lang::t('ui.tb.editmenu.select_loop'), ''], ['select-sharp', Lang::t('ui.tb.editmenu.select_sharp'), ''], ['select-free', Lang::t('ui.tb.editmenu.select_free'), ''], ['select-surplus', Lang::t('ui.tb.editmenu.select_surplus'), ''], ['face-sketch', Lang::t('ui.tb.editmenu.face_sketch'), ''], ['sketch-place', Lang::has('mw1584.name') ? Lang::t('mw1584.name') : 'Move sketch', ''], ['select-none', Lang::t('ui.tb.editmenu.select_none'), 'Esc'], null, ['ask-pin', Lang::t('ui.tb.editmenu.ask_pin'), ''], ['ask-pin-add', Lang::t('ui.tb.editmenu.ask_pin_add'), ''], ['ask-unpin', Lang::t('ui.tb.editmenu.ask_unpin'), ''], null, ['history-play', Lang::t('history.play.menu'), ''], ['rebuild-all', Lang::t('history.rebuild_all.menu'), ''], ['deleted-items', Lang::t('deleted.title'), ''], ['my-objects', Lang::t('myobj.title'), ''],   // 0.13 PO.3: My objects (no key)   // i18n-ignore: the third item of each is a key name (Ctrl+X, Delete, Esc) shown in <kbd>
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
                    ['tool-freehand', Lang::t('ui.tb.sketchmenu.freehand'), ''], ['tool-blend', Lang::t('ui.tb.sketchmenu.blend'), ''], ['tool-cspline', Lang::t('ui.tb.sketchmenu.tool_cspline'), ''], ['tool-extend', Lang::t('ui.tb.sketchmenu.tool_extend'), 'E'], ['tool-offset', Lang::t('ui.tb.sketchmenu.tool_offset'), 'O'], ['tool-mirror', Lang::t('ui.tb.sketchmenu.tool_mirror'), 'M'], null,   // i18n-ignore: the third item is a shortcut key
                    ['tool-polygon', Lang::t('ui.tb.sketchmenu.tool_polygon'), ''], ['tool-slot', Lang::t('ui.tb.sketchmenu.tool_slot'), ''], null,
                    ['tool-rect-center', Lang::t('ui.tb.sketchmenu.rect_center'), ''], ['tool-rect-3p', Lang::t('ui.tb.sketchmenu.rect_3p'), ''], ['tool-rect-rounded', Lang::t('ui.tb.sketchmenu.rect_rounded'), ''], ['tool-circle-2p', Lang::t('ui.tb.sketchmenu.circle_2p'), ''], ['tool-circle-3p', Lang::t('ui.tb.sketchmenu.circle_3p'), ''], ['tool-circle-tangent', Lang::t('ui.tb.sketchmenu.circle_tangent'), ''],   // 0.13 ORS4.22
                    ['tool-polygon-side', Lang::t('ui.tb.sketchmenu.polygon_side'), ''], ['tool-polygon-around', Lang::t('ui.tb.sketchmenu.polygon_around'), ''], ['tool-slot-overall', Lang::t('ui.tb.sketchmenu.slot_overall'), ''], ['tool-slot-center', Lang::t('ui.tb.sketchmenu.slot_center'), ''], ['tool-slot-arc', Lang::t('ui.tb.sketchmenu.slot_arc'), ''], ['tool-line-mid', Lang::t('ui.tb.sketchmenu.line_mid'), ''], null,
                    ['tool-chamfer', Lang::t('ui.tb.sketchmenu.chamfer'), ''], ['tool-chamfer-2d', Lang::t('ui.tb.sketchmenu.chamfer_2d'), ''], ['tool-chamfer-angle', Lang::t('ui.tb.sketchmenu.chamfer_angle'), ''], null,
                    ['tool-sk-move', Lang::t('ui.tb.sketchmenu.sk_move'), ''], ['tool-sk-copy', Lang::t('ui.tb.sketchmenu.sk_copy'), ''], ['tool-sk-rotate', Lang::t('ui.tb.sketchmenu.sk_rotate'), ''], ['tool-sk-scale', Lang::t('ui.tb.sketchmenu.sk_scale'), ''], ['tool-sk-split', Lang::t('ui.tb.sketchmenu.sk_split'), ''], ['tool-sk-divide', Lang::t('ui.tb.sketchmenu.sk_divide'), ''], ['tool-spline-point', Lang::t('ui.tb.sketchmenu.spline_point'), ''], ['tool-spline-end', Lang::t('ui.tb.sketchmenu.spline_end'), ''], ['sk-simplify', Lang::t('ui.tb.sketchmenu.spline_simplify'), ''],   // 0.13 ORS4.23
                    ['sk-select-chain', Lang::t('ui.tb.sketchmenu.sk_select_chain'), ''], ['sk-check-profile', Lang::t('ui.tb.sketchmenu.sk_check_profile'), ''], ['sk-tie-ends', Lang::t('ui.tb.sketchmenu.sk_tie_ends'), ''], ['sk-remove-doubles', Lang::t('ui.tb.sketchmenu.sk_remove_doubles'), ''], ['sk-close-line', Lang::t('ui.tb.sketchmenu.sk_close_line'), ''], ['sk-merge-regions', Lang::t('ui.tb.sketchmenu.sk_merge_regions'), ''], ['sk-fit-arcs', Lang::t('ui.tb.sketchmenu.sk_fit_arcs'), ''], ['sk-add-relations', Lang::t('ui.tb.sketchmenu.sk_add_relations'), ''], ['sk-fully-define', Lang::t('define.title'), ''], ['sk-fit-relation', Lang::t('ui.tb.sketchmenu.sk_fit_relation'), ''], ['sk-hide-relations', Lang::t('ui.tb.sketchmenu.sk_hide_relations'), ''], ['sk-show-sizes', Lang::t('ui.tb.sketchmenu.sk_show_sizes'), ''], ['sketch-replane', Lang::t('ui.tb.sketchmenu.sk_replane'), ''], ['sketch-replace', Lang::t('ui.tb.sketchmenu.sk_replace'), ''], null,
                    ['tool-airfoil', Lang::t('ui.tb.sketchmenu.airfoil'), ''], ['tool-airfoil-file', Lang::t('ui.tb.sketchmenu.airfoil_file'), ''], ['tool-formula', Lang::t('ui.tb.sketchmenu.formula'), ''], ['tool-svg', Lang::t('ui.tb.sketchmenu.svg_pdf'), ''], null,   // 0.13 ORS4.24
                    ['tool-xline', Lang::t('ui.tb.sketchmenu.xline'), ''], ['tool-xline-h', Lang::t('ui.tb.sketchmenu.xline_h'), ''], ['tool-xline-v', Lang::t('ui.tb.sketchmenu.xline_v'), ''], ['tool-xline-angle', Lang::t('ui.tb.sketchmenu.xline_angle'), ''], ['tool-xline-bisect', Lang::t('ui.tb.sketchmenu.xline_bisect'), ''], ['tool-xline-parallel', Lang::t('ui.tb.sketchmenu.xline_parallel'), ''], ['tool-xline-perp', Lang::t('ui.tb.sketchmenu.xline_perp'), ''], ['tool-xline-tangent', Lang::t('ui.tb.sketchmenu.xline_tangent'), ''], null,
                    ['tool-ellipse', Lang::t('ui.tb.sketchmenu.tool_ellipse'), ''], ['tool-ellipse-arc', Lang::t('ui.tb.sketchmenu.tool_ellipse_arc'), ''], ['tool-ellipse-box', Lang::t('ui.tb.sketchmenu.tool_ellipse_box'), ''], ['tool-tangent-arc', Lang::t('ui.tb.sketchmenu.tool_tangent_arc'), ''], ['tool-conic', Lang::t('ui.tb.sketchmenu.tool_conic'), ''], ['tool-text', Lang::t('ui.tb.sketchmenu.tool_text'), ''], null,   // ORS4.20, 0.13 MW.7
                    ['tool-lpattern', Lang::t('ui.tb.sketchmenu.tool_lpattern'), ''], ['tool-cpattern', Lang::t('ui.tb.sketchmenu.tool_cpattern'), ''], ['tool-ppattern', Lang::t('ui.tb.sketchmenu.tool_ppattern'), ''], null,
                    ['tool-project', Lang::t('ui.tb.sketchmenu.tool_project'), ''], ['tool-surface-line', Lang::t('ui.tb.sketchmenu.surface_line'), ''], ['tool-intersect', Lang::t('ui.tb.sketchmenu.tool_intersect'), ''], ['tool-outline', Lang::t('ui.tb.sketchmenu.tool_outline'), ''], ['tool-swept', Lang::t('ui.tb.sketchmenu.tool_swept'), ''],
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
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-compare" title="<?= Lang::e('compare.menu.title') ?>"><?= Lang::e('compare.menu') ?></button>
                <button type="button" role="menuitem" data-cmd="view-sign-files" title="<?= Lang::e('sign.menu.title') ?>"><?= Lang::e('sign.menu') ?></button>
                <button type="button" role="menuitem" data-cmd="view-mass" title="<?= Lang::e('ui.tb.views.mass.title') ?>"><?= Lang::e('ui.tb.views.mass') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-note" title="<?= Lang::e('ui.tb.views.note.title') ?>"><?= Lang::e('ui.tb.views.note') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-notes" title="<?= Lang::e('ui.tb.views.notes.title') ?>"><?= Lang::e('ui.tb.views.notes') ?></button>
                <button type="button" role="menuitem" data-cmd="view-conversation" title="<?= Lang::e('talk.menu.title') ?>"><?= Lang::e('talk.menu') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-datum" title="<?= Lang::e('ui.tb.views.datum.title') ?>"><?= Lang::e('ui.tb.views.datum') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-tolframe" title="<?= Lang::e('ui.tb.views.tolframe.title') ?>"><?= Lang::e('ui.tb.views.tolframe') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-sizenote" title="<?= Lang::e('ui.tb.views.sizenote.title') ?>"><?= Lang::e('ui.tb.views.sizenote') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-dimension" title="<?= Lang::e('ui.tb.views.dimension.title') ?>"><?= Lang::e('ui.tb.views.dimension') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-ordinate" title="<?= Lang::e('ui.tb.views.ordinate.title') ?>"><?= Lang::e('ui.tb.views.ordinate') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-annots" title="<?= Lang::e('ui.tb.views.annots.title') ?>"><?= Lang::e('ui.tb.views.annots') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-holes"><?= Lang::e('holes.menu') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-threadfind"><?= Lang::e('threadfind.title') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-checks" title="<?= Lang::e('ui.tb.views.checks.title') ?>"><?= Lang::e('ui.tb.views.checks') ?></button>
                <button type="button" role="menuitem" data-cmd="view-frame-check" title="<?= Lang::e('ui.tb.views.frame.title') ?>"><?= Lang::e('ui.tb.views.frame') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-refpics" title="<?= Lang::e('ui.tb.views.refpics.title') ?>"><?= Lang::e('ui.tb.views.refpics') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-section" title="<?= Lang::e('section.menu.title') ?>"><?= Lang::e('section.menu') ?> <kbd>X</kbd></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-light" title="<?= Lang::e('asm.light.title') ?>"><?= Lang::e('asm.light.menu') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-draft" title="<?= Lang::e('draft.menu.title') ?>"><?= Lang::e('draft.menu') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-zebra" title="<?= Lang::e('analysis.menu.zebra.title') ?>"><?= Lang::e('analysis.menu.zebra') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-curvature" title="<?= Lang::e('analysis.menu.curvature.title') ?>"><?= Lang::e('analysis.menu.curvature') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-symmetry" title="<?= Lang::e('analysis.menu.symmetry.title') ?>"><?= Lang::e('analysis.menu.symmetry') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-facekinds" title="<?= Lang::e('analysis.menu.kind.title') ?>"><?= Lang::e('analysis.menu.kind') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-hairs" title="<?= Lang::e('analysis.menu.hairs.title') ?>"><?= Lang::e('analysis.menu.hairs') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-continuity" title="<?= Lang::e('analysis.menu.continuity.title') ?>"><?= Lang::e('analysis.menu.continuity') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="true" data-cmd="view-planes" title="<?= Lang::e('ui.tb.views.planes.title') ?>"><?= Lang::e('ui.tb.views.planes') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-sketch-steps" title="<?= Lang::e('sksteps.menu.title') ?>"><?= Lang::e('input.cmd.view.sketch-steps') ?></button><?php /* MW.1449: sketch-steps-ui.js */ ?>
                <?php /* 0.14 MW.311: screen-only looks of the drawing sheet (kept in this browser, never in the drawing); they act while a sheet is open */ ?>
                <button type="button" role="menuitemcheckbox" aria-checked="false" aria-pressed="false" data-cmd="dr-thinlines" title="<?= Lang::e('draw.menu.thin.title') ?>"><?= Lang::e('draw.menu.thin') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" aria-pressed="false" data-cmd="dr-holdwidths" title="<?= Lang::e('draw.menu.hold.title') ?>"><?= Lang::e('draw.menu.hold') ?></button>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="dr-readable" title="<?= Lang::e('draw.menu.readable.title') ?>"><?= Lang::e('draw.menu.readable') ?></button>
                <button type="button" role="menuitem" data-cmd="view-body-next" title="<?= Lang::e('bodies.step.next.title') ?>"><?= Lang::e('input.cmd.view.body-next') ?> <kbd>N</kbd></button>
                <button type="button" role="menuitem" data-cmd="view-body-prev" title="<?= Lang::e('bodies.step.prev.title') ?>"><?= Lang::e('input.cmd.view.body-prev') ?> <kbd>Shift+N</kbd></button>
                <button type="button" role="menuitem" data-cmd="view-invert-hidden" title="<?= Lang::e('bodies.invert.title') ?>"><?= Lang::e('input.cmd.view.invert-hidden') ?></button>
                <hr>
                <button type="button" role="menuitem" data-cmd="view-actual" title="<?= Lang::e('actualsize.hint') ?>"><?= Lang::e('input.cmd.view.actual-size') ?></button><?php /* MW.1220 */ ?>
                <?php foreach (['iso', 'front', 'back', 'top', 'bottom', 'right', 'left'] as $__v): ?>
                  <button type="button" role="menuitem" data-cmd="view-<?= e($__v) ?>"><?= Lang::e('ui.tb.view.' . $__v) ?></button>
                <?php endforeach; ?>
                <hr><?php /* 0.16 ORS4.33: how the part is drawn (view3d.js setDisplayStyle) */ ?>
                <?php foreach (['shaded', 'plain', 'hidden', 'wire', 'see'] as $__v): ?>
                  <button type="button" role="menuitemradio" aria-checked="<?= $__v === 'shaded' ? 'true' : 'false' ?>" data-cmd="view-style-<?= e($__v) ?>"><?= Lang::e('input.cmd.view.style-' . $__v) ?></button>
                <?php endforeach; ?>
                <button type="button" role="menuitemcheckbox" aria-checked="true" data-cmd="view-tangent-edges" title="<?= Lang::e('view.tangent.tip') ?>"><?= Lang::e('input.cmd.view.tangent-edges') ?></button><?php /* MW.1545 */ ?>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-quick-measure" title="<?= Lang::e('views.quick.title') ?>"><?= Lang::e('input.cmd.view.quick-measure') ?></button><?php /* MW.1574 */ ?>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-sketch-preview" hidden><?= Lang::has('input.cmd.sketch.preview') ? Lang::e('input.cmd.sketch.preview') : 'Sketch preview' ?> <kbd>Shift+W</kbd></button><?php /* MW.1594 */   // i18n-ignore: English until the key is in lang/en.json ?>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-sketch-present" hidden><?= Lang::has('input.cmd.sketch.presentation') ? Lang::e('input.cmd.sketch.presentation') : 'Sketch presentation' ?> <kbd>Shift+P</kbd></button><?php /* MW.1594 */   // i18n-ignore: English until the key is in lang/en.json ?>
                <button type="button" role="menuitem" data-cmd="view-undo-sizes"><?= Lang::has('input.cmd.view.undo-sizes') ? Lang::e('input.cmd.view.undo-sizes') : 'Undo history sizes' ?></button><?php /* MW.1593 */   // i18n-ignore: English until the key is in lang/en.json ?>
                <hr><?php /* 0.17 ORS4.33: view-look.js */ ?>
                <?php foreach (['persp' => false, 'floor' => false, 'shadow' => false, 'axes' => true, 'refs' => true] as $__v => $__on): ?>
                  <button type="button" role="menuitemcheckbox" aria-checked="<?= $__on ? 'true' : 'false' ?>" data-cmd="view-look-<?= e($__v) ?>"><?= Lang::e('input.cmd.view.look-' . $__v) ?></button>
                <?php endforeach; ?>
                <button type="button" role="menuitemcheckbox" aria-checked="false" data-cmd="view-spin"><?= Lang::e('input.cmd.view.spin') ?></button>
                <button type="button" role="menuitem" data-cmd="view-split"><?= Lang::e('input.cmd.view.split') ?></button>
                <hr><?php /* MW.664: the home view saved with the design; roll and level (home-view-ui.js) */ ?>
                <button type="button" role="menuitem" data-cmd="view-home"><?= Lang::e('input.cmd.view.home') ?> <kbd>Home</kbd></button>
                <button type="button" role="menuitem" data-cmd="view-home-set" title="<?= Lang::e('homeview.set.hint') ?>"><?= Lang::e('input.cmd.view.home-set') ?></button>
                <button type="button" role="menuitem" data-cmd="view-home-reset"><?= Lang::e('input.cmd.view.home-reset') ?></button>
                <button type="button" role="menuitem" data-cmd="view-roll-left"><?= Lang::e('input.cmd.view.roll-left') ?> <kbd>Alt+←</kbd></button>
                <button type="button" role="menuitem" data-cmd="view-roll-right"><?= Lang::e('input.cmd.view.roll-right') ?> <kbd>Alt+→</kbd></button>
                <?php foreach (['left', 'right', 'up', 'down'] as $__d): /* MW.1692: no menu lines; the key styles and the palette press these */ ?><button type="button" hidden data-cmd="view-turn-<?= $__d ?>"></button><?php endforeach; ?>
                <button type="button" role="menuitem" data-cmd="view-level"><?= Lang::e('input.cmd.view.level') ?></button>
                <button type="button" role="menuitem" data-cmd="view-hold" title="<?= Lang::e('viewhold.hold.hint') ?>"><?= Lang::e('input.cmd.view.hold') ?></button><?php /* MW.1249: view-hold-ui.js */ ?>
                <button type="button" role="menuitem" hidden data-cmd="view-release"><?= Lang::e('input.cmd.view.release') ?> <kbd>Esc</kbd></button>
                <hr><?php /* 0.14 MW.160: views saved by name; the list is drawn by named-views-ui.js */ ?>
                <button type="button" role="menuitem" data-cmd="view-save" title="<?= Lang::e('namedviews.save.hint') ?>"><?= Lang::e('namedviews.save') ?></button>
                <div class="pc-views" data-saved-views></div>
                <?php /* 0.16 MW.1132: the Views panel, and the views to a file, from a file and from another open part */ ?>
                <button type="button" role="menuitem" data-cmd="view-panel" title="<?= Lang::e('namedviews.panel.hint') ?>"><?= Lang::e('namedviews.panel') ?></button>
                <button type="button" role="menuitem" data-cmd="view-save-file" title="<?= Lang::e('namedviews.file.save.hint') ?>"><?= Lang::e('namedviews.file.save') ?></button>
                <button type="button" role="menuitem" data-cmd="view-load-file" title="<?= Lang::e('namedviews.file.load.hint') ?>"><?= Lang::e('namedviews.file.load') ?></button>
                <button type="button" role="menuitem" data-cmd="view-copy-from" title="<?= Lang::e('namedviews.copy.hint') ?>"><?= Lang::e('namedviews.copy') ?></button>
                <?php foreach ([1, 2, 3, 4] as $__n): /* Alt+1 … Alt+4 press these (input-partcraft.js) */ ?>
                  <button type="button" hidden data-cmd="view-saved-<?= $__n ?>"><?= Lang::e('input.cmd.view.saved-' . $__n) ?></button>
                <?php endforeach; ?>
              </div>
            </details>
          <?php endif; ?>
          <?php if ($__group === 'File'): ?><?php /* i18n-ignore: the group's key, not shown */ ?>
            <details class="pc-menu" data-import-menu><?php /* SU.615, DC.125: one compact menu, so the File group stays narrow */ ?>
              <summary class="pc-tool" title="<?= Lang::e('ui.tb.import.title') ?>"><i class="bi bi-box-arrow-in-down" aria-hidden="true"></i><span><?= Lang::e('ui.tb.import') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <button type="button" role="menuitem" data-cmd="open-no-points" title="<?= Lang::e('ui.tb.file.open_no_points.title') ?>"><?= Lang::e('ui.tb.file.open_no_points') ?></button><?php /* 0.15 MW.731 */ ?>
                <button type="button" role="menuitem" data-cmd="open-link" title="<?= Lang::e('ui.tb.file.open_link.title') ?>"><?= Lang::e('ui.tb.file.open_link') ?></button>
                <button type="button" role="menuitem" data-cmd="open-many-step" title="<?= Lang::e('ui.tb.file.open_many.title') ?>"><?= Lang::e('ui.tb.file.open_many') ?></button>
                <button type="button" role="menuitem" data-cmd="several-files" title="<?= Lang::e('ui.tb.file.several.title') ?>"><?= Lang::e('ui.tb.file.several') ?></button>
                <button type="button" role="menuitem" data-cmd="import-dxf" title="<?= Lang::e('ui.tb.file.import_dxf.title') ?>"><?= Lang::e('ui.tb.file.import_dxf') ?></button>
              </div>
            </details>
            <details class="pc-menu" data-export-menu>
              <summary class="pc-tool" title="<?= Lang::e('ui.tb.export.title') ?>"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i><span><?= Lang::e('ui.tb.export') ?></span></summary>
              <div class="pc-menu-list" role="menu">
                <button type="button" role="menuitem" data-cmd="export-print"><?= Lang::e('ui.tb.export.print') ?></button>
                <button type="button" role="menuitem" data-cmd="export-geom"><?= Lang::e('ui.tb.export.geom') ?></button>
                <button type="button" role="menuitem" data-cmd="export-make-machining" title="<?= Lang::e('ui.tb.export.make-machining.title') ?>"><?= Lang::e('ui.tb.export.make-machining') ?></button><?php /* 0.14 MW.361 */ ?>
                <button type="button" role="menuitem" data-cmd="export-make-molding" title="<?= Lang::e('ui.tb.export.make-molding.title') ?>"><?= Lang::e('ui.tb.export.make-molding') ?></button>
                <button type="button" role="menuitem" data-cmd="export-scaled" title="<?= Lang::e('ui.tb.export.scaled.title') ?>"><?= Lang::e('ui.tb.export.scaled') ?></button>
                <button type="button" role="menuitem" data-cmd="export-split" title="<?= Lang::e('ui.tb.export.split.title') ?>"><?= Lang::e('ui.tb.export.split') ?></button>
                <button type="button" role="menuitem" data-cmd="export-colorsplit" title="<?= Lang::e('ui.tb.export.colorsplit.title') ?>"><?= Lang::e('ui.tb.export.colorsplit') ?></button>
                <button type="button" role="menuitem" data-cmd="export-cut-threads" title="<?= Lang::e('thread.export.menu.title') ?>"><?= Lang::e('thread.export.menu') ?></button>
                <button type="button" role="menuitem" data-cmd="export-stl"><?= Lang::e('ui.tb.export.stl') ?></button>
                <button type="button" role="menuitem" data-cmd="export-3mf"><?= Lang::e('ui.tb.export.3mf') ?></button>
                <button type="button" role="menuitem" data-cmd="export-fbx"><?= Lang::e('ui.tb.export.fbx') ?></button><?php /* 0.13 ORS5.2 */ ?>
                <button type="button" role="menuitem" data-cmd="export-obj"><?= Lang::e('mw169.menu.obj') ?></button><?php /* 0.14 MW.169 */ ?>
                <button type="button" role="menuitem" data-cmd="export-glb"><?= Lang::e('mw169.menu.glb') ?></button>
                <button type="button" role="menuitem" data-cmd="export-gltf"><?= htmlspecialchars(Lang::has('mw1714.menu.gltf') ? Lang::t('mw1714.menu.gltf') : 'glTF text, one self-contained file (.gltf)', ENT_QUOTES) /* 0.16 MW.1714; English until the key is in lang/en.json */ ?></button>
                <button type="button" role="menuitem" data-cmd="export-ply"><?= Lang::e('mw169.menu.ply') ?></button>
                <button type="button" role="menuitem" data-cmd="export-wrl" title="<?= Lang::e('mw1087.menu.title') ?>"><?= Lang::e('mw1087.menu.wrl') ?></button><?php /* 0.16 MW.1087 */ ?>
                <button type="button" role="menuitem" data-cmd="export-amf" title="<?= Lang::e('mw1087.menu.title') ?>"><?= Lang::e('mw1087.menu.amf') ?></button>
                <button type="button" role="menuitem" data-cmd="export-scad" title="<?= Lang::e('mw1195.menu.title') ?>"><?= Lang::e('mw1195.menu.scad') ?></button><?php /* 0.16 MW.1195 */ ?>
                <button type="button" role="menuitem" data-cmd="export-bdf"><?= Lang::e('nas.menu') ?></button>
                <button type="button" role="menuitem" data-cmd="export-asm-print"><?= Lang::e('ui.tb.export.asmprint') ?></button><?php /* 0.13 MW.62 */ ?>
                <button type="button" role="menuitem" data-cmd="export-print-overview"><?= Lang::e('mw758.menu') ?></button><?php /* 0.15 MW.758 */ ?>
                <button type="button" role="menuitem" data-cmd="export-print-copies"><?= Lang::e('ui.tb.export.printcopies') ?></button><?php /* 0.16 MW.1113 */ ?>
                <button type="button" role="menuitem" data-cmd="export-asm-pack"><?= Lang::e('ui.tb.export.pack3d') ?></button><?php /* 0.14 MW.442 */ ?>
                <button type="button" role="menuitem" data-cmd="export-flat-dxf"><?= Lang::e('ui.tb.export.flatdxf') ?></button><?php /* 0.14 MW.343 */ ?>
                <button type="button" role="menuitem" data-cmd="export-step"><?= Lang::e('ui.tb.export.step') ?></button>
                <button type="button" role="menuitem" data-cmd="export-iges" title="<?= Lang::e('ui.tb.export.iges.title') ?>"><?= Lang::e('ui.tb.export.iges') ?></button><?php /* 0.14 CVT.1 */ ?>
                <?php foreach (['fcstd' => 'fcstd', 'sldprt' => 'sldprt', 'f3d' => 'f3d', '3dm' => 'rhino', 'usd-exact' => 'usd'] as $__cmd => $__kind): /* 0.14 CVT.1: new files from this part */ ?>
                <button type="button" role="menuitem" data-cmd="export-<?= $__cmd ?>" title="<?= Lang::e($__kind === 'rhino' ? 'app.export.3dm_title' : 'convert.write.menu_title.' . $__kind) /* MW.948: our own .3dm writer */ ?>"><?= Lang::e('convert.write.menu.' . $__kind) ?></button>
                <?php endforeach; ?>
                <button type="button" role="menuitem" data-cmd="export-original" title="<?= Lang::e('convert.original.menu_title') ?>"><?= Lang::e('convert.original.menu') ?></button>
                <button type="button" role="menuitem" data-cmd="export-brep" title="<?= Lang::e('ui.tb.export.brep.title') ?>"><?= Lang::e('ui.tb.export.brep') ?></button><?php /* 0.13 MW.3 */ ?>
                <button type="button" role="menuitem" data-cmd="export-step214"><?= Lang::e('ui.tb.export.step214') ?></button>
                <button type="button" role="menuitem" data-cmd="export-step203"><?= Lang::e('ui.tb.export.step203') ?></button>
                <button type="button" role="menuitem" data-cmd="export-step-faceted"><?= Lang::e('ui.tb.export.step_faceted') ?></button>
                <button type="button" role="menuitem" data-cmd="export-step214-faceted"><?= Lang::e('ui.tb.export.step214_faceted') ?></button>
                <button type="button" role="menuitem" data-cmd="export-step203-faceted"><?= Lang::e('ui.tb.export.step203_faceted') ?></button>
                <button type="button" role="menuitem" data-cmd="export-ifc" title="<?= Lang::e('ui.tb.export.ifc.title') ?>"><?= Lang::e('ui.tb.export.ifc') ?></button>
                <button type="button" role="menuitem" data-cmd="export-ifc-engine" data-engine-ifc hidden title="<?= Lang::e('convert.ifc.menu_title') ?>"><?= Lang::e('convert.ifc.menu') ?></button><?php /* 0.14 CVT.1: shown once a CAD file was opened through the conversion engine */ ?>
                <?php /* 0.10 SU.1814 (bim-part-link-10): part-link-pc.js. The command works only for a part that came from BimCraft (part.bimLink). */ ?>
                <button type="button" role="menuitem" data-cmd="link-save-back" title="<?= Lang::e('partlink.pc.menu_title') ?>"><?= Lang::e('partlink.pc.menu') ?></button>
                <button type="button" role="menuitem" data-cmd="export-usd" title="<?= Lang::e('usd.export.title') ?>"><?= Lang::e('usd.menu.usdz') ?></button><?php /* 0.7 XF.8 (session usd): usd-partcraft.js */ ?>
                <button type="button" role="menuitem" data-cmd="export-sw-step" title="<?= Lang::e('ui.tb.export.sw_step.title') ?>"><?= Lang::e('ui.tb.export.sw_step') ?></button>
                <button type="button" role="menuitem" data-cmd="export-sw-macro" title="<?= Lang::e('ui.tb.export.sw_macro.title') ?>"><?= Lang::e('ui.tb.export.sw_macro') ?></button>
                <a role="menuitem" class="pc-menu-link" data-sw-back href="<?= e($__build['url']) ?>CadCraftExport.swb" download="CadCraftExport.swb" title="<?= Lang::e('ui.tb.export.sw_back.title') ?>"><?= Lang::e('ui.tb.export.sw_back') ?></a>
                <button type="button" role="menuitem" data-cmd="export-dxf"><?= Lang::e('ui.tb.export.dxf') ?></button>
                <button type="button" role="menuitem" data-cmd="export-dxf2000" title="<?= Lang::e('ui.tb.export.dxf2000.title') ?>"><?= Lang::e('ui.tb.export.dxf2000') ?></button><?php /* DC.125 */ ?>
                <button type="button" role="menuitem" data-cmd="export-outline" title="<?= Lang::e('ui.tb.export.outline.title') ?>"><?= Lang::e('ui.tb.export.outline') ?></button><?php /* MW.231 */ ?>
                <button type="button" role="menuitem" data-cmd="export-view-lines" title="<?= Lang::e('ui.tb.export.view_lines.title') ?>"><?= Lang::e('ui.tb.export.view_lines') ?></button><?php /* MW.1765 */ ?>
                <button type="button" role="menuitem" data-cmd="export-template" title="<?= Lang::e('ui.tb.export.template.title') ?>"><?= Lang::e('ui.tb.export.template') ?></button><?php /* MW.61 */ ?>
                <button type="button" role="menuitem" data-cmd="export-nest" title="<?= Lang::e('ui.tb.export.nest.title') ?>"><?= Lang::e('ui.tb.export.nest') ?></button>
                <button type="button" role="menuitem" data-cmd="export-sheets" title="<?= Lang::e('ui.tb.export.sheets.title') ?>"><?= Lang::e('ui.tb.export.sheets') ?></button>
                <button type="button" role="menuitem" data-cmd="export-laser" title="<?= Lang::e('ui.tb.export.laser.title') ?>"><?= Lang::e('ui.tb.export.laser') ?></button>
                <button type="button" role="menuitem" data-cmd="export-ccx" title="<?= Lang::e('ui.tb.export.ccx.title') ?>"><?= Lang::e('ui.tb.export.ccx') ?></button>
                <button type="button" role="menuitem" data-cmd="import-frd" title="<?= Lang::e('ui.tb.export.frd.title') ?>"><?= Lang::e('ui.tb.export.frd') ?></button>
                <button type="button" role="menuitem" data-cmd="export-pptx">Presentation (.pptx)…</button><?php /* MW.1661: pptx-ui.js writes the words */ ?>
                <button type="button" role="menuitem" data-cmd="export-drawing"><?= Lang::e('ui.tb.export.drawing') ?></button>
                <button type="button" role="menuitem" data-cmd="export-bom" hidden><?= Lang::e('ui.tb.export.bom') ?></button>
                <button type="button" role="menuitem" data-cmd="export-robot" title="<?= Lang::e('ui.tb.export.robot.title') ?>" hidden><?= Lang::e('ui.tb.export.robot') ?></button><?php /* ORS4.6 */ ?>
                <hr><?php /* 0.14 MW.224: one zip with the files, the drawings and copies */ ?>
                <button type="button" role="menuitem" data-cmd="save-package" title="<?= Lang::e('mw224.menu.title') ?>"><?= Lang::e('mw224.menu') ?></button>
              </div>
            </details>
          <?php endif; ?>
        </div>
      </div>
    <?php endforeach; ?>
    <input type="file" class="visually-hidden" accept=".json,application/json,.step,.stp,.brep,.brp,.stl,.obj,.ply,.3mf,.nas,.bdf,.dat,.3dm,.kicad_pcb,.kicad_pro,.zip,.dxf,.fcstd,.sldprt,.sldasm,.sc,.solidcraft,.igs,.iges,.usd,.usda,.usdc,.usdz,.f3d,.f3z,.ipt,.iam,.catpart,.prt,.ics,.sat,.sab,.smt,.smb,.ad_prt,.par,.psm,.asm,.pvz,.eprt,.easm,.stpz,.3dxml,.x_t,.x_b,.xmt_txt,.xmt_bin" tabindex="-1" aria-hidden="true" data-file multiple>
    <input type="file" class="visually-hidden" accept=".json,application/json" multiple tabindex="-1" aria-hidden="true" data-insert-file>
  </div>

  <aside class="pc-panel pc-left" aria-label="<?= Lang::e('ui.left.aria') ?>">
    <section class="pc-sec">
      <div class="pc-sec-head">
        <h2 class="pc-h" data-part-name><?= Lang::e('ui.left.part_name') ?></h2>
        <span class="pc-roll" role="group" aria-label="<?= Lang::e('ui.roll.aria') ?>">
          <button type="button" class="pc-btn pc-btn-sm btn-icon-cc" data-roll="back" title="<?= Lang::e('ui.roll.back.title') ?>" aria-label="<?= Lang::e('ui.roll.back') ?>"><i class="bi bi-chevron-up" aria-hidden="true"></i></button>
          <button type="button" class="pc-btn pc-btn-sm btn-icon-cc" data-roll="forward" title="<?= Lang::e('ui.roll.forward.title') ?>" aria-label="<?= Lang::e('ui.roll.forward') ?>"><i class="bi bi-chevron-down" aria-hidden="true"></i></button>
          <button type="button" class="pc-btn pc-btn-sm btn-icon-cc" data-roll="end" title="<?= Lang::e('ui.roll.end.title') ?>" aria-label="<?= Lang::e('ui.roll.end') ?>"><i class="bi bi-chevron-bar-down" aria-hidden="true"></i></button>
        </span>
      </div>
      <ul class="pc-tree" role="tree" aria-label="<?= Lang::e('ui.left.aria') ?>" data-tree></ul>
      <p class="pc-note" data-tree-note><?= Lang::e('ui.left.note.edit') ?> <?= $__lx('ui.left.note.move', ['keys' => '<kbd>Alt</kbd>+<kbd>↑</kbd>/<kbd>↓</kbd>']) ?> <?= $__lx('ui.left.note.roll', ['back' => '<kbd>[</kbd>', 'forward' => '<kbd>]</kbd>', 'end' => '<kbd>End</kbd>']) ?><?php /* i18n-ignore: key names */ ?></p>
      <p class="pc-note" data-asm-note hidden><?= $__lx('ui.left.asm_note', ['key' => '<kbd>J</kbd>']) ?></p>
    </section>
    <section class="pc-sec" data-selsets-sec data-af-free><?php /* 0.14 MW.379: selections kept by name; drawn by named-selections-ui.js */ ?>
      <div class="pc-sec-head">
        <h2 class="pc-h pc-selsets-h"><?= Lang::e('mw379.title') ?></h2>
        <button type="button" class="pc-btn pc-btn-sm btn-line btn-xs-cc" data-selsets-save title="<?= Lang::e('mw379.save.tip') ?>"><?= Lang::e('mw379.save') ?></button>
      </div>
      <div class="pc-views pc-selsets" data-selsets></div>
      <p class="pc-note" data-selsets-empty><?= Lang::e('mw379.empty') ?></p>
    </section>
    <section class="pc-sec" data-views-sec data-af-free hidden><?php /* 0.16 MW.1132: the Views panel, drawn by named-views-panel.js; opened from View › Views */ ?>
      <div class="pc-sec-head">
        <h2 class="pc-h"><?= Lang::e('namedviews.panel.title') ?></h2>
        <button type="button" class="pc-btn pc-btn-sm btn-line btn-xs-cc" data-views-panel-close><?= Lang::e('namedviews.panel.close') ?></button>
      </div>
      <ul class="pc-vp" role="listbox" aria-label="<?= Lang::e('namedviews.panel.title') ?>" data-views-panel-list></ul>
      <p class="pc-note" data-views-panel-empty><?= Lang::e('namedviews.panel.empty') ?></p>
    </section>
    <section class="pc-sec">
      <h2 class="pc-h" data-facts-h><?= Lang::e('ui.left.facts') ?></h2>
      <dl class="pc-dl" data-facts></dl>
    </section>
  </aside>

  <section class="pc-stage" aria-label="<?= Lang::e('ui.stage.aria') ?>" data-stage>
    <nav class="pc-ptabs" data-ptabs hidden aria-label="<?= Lang::e('ptabs.label') ?>"></nav>
    <button type="button" hidden tabindex="-1" aria-hidden="true" data-ptab-cmd="next"></button><button type="button" hidden tabindex="-1" aria-hidden="true" data-ptab-cmd="prev"></button>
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
      <button type="button" class="pc-btn btn-line btn-xs-cc" data-sketch-grid aria-pressed="false"><i class="bi bi-grid-3x3" aria-hidden="true"></i> <span data-sketch-grid-text><?= Lang::e('ui.sketch.grid') ?></span></button>
      <button type="button" class="pc-btn btn-line btn-xs-cc" data-sketch-grid-spacing title="<?= Lang::e('pc.grid.button.title') ?>"><?= Lang::e('pc.grid.button') ?></button>
      <button type="button" class="pc-btn btn-line btn-xs-cc is-on" data-sketch-others aria-pressed="true" title="<?= Lang::e('ui.sketch.others.title_faded') ?>"><i class="bi bi-check-square" aria-hidden="true"></i> <?= Lang::e('ui.sketch.others') ?></button>
      <button type="button" class="pc-btn btn-line btn-xs-cc is-on" data-sketch-follow aria-pressed="true" title="<?= Lang::e('ui.sketch.follow.title') ?>" hidden><i class="bi bi-check-square" aria-hidden="true"></i> <?= Lang::e('ui.sketch.follow') ?></button>
      <button type="button" class="pc-btn btn-line btn-xs-cc" data-sketch-square aria-pressed="false" title="<?= Lang::e('mw1429.square.title') ?>"><i class="bi bi-aspect-ratio" aria-hidden="true"></i> <?= Lang::e('mw1429.square') ?></button>
    </div>
    <div class="pc-sketch-bar" data-form-bar hidden>
      <span class="pc-chip" data-form-state></span>
      <span class="pc-sketch-name" data-form-name></span>
    </div>
    <div class="pc-touchbar" role="toolbar" aria-label="<?= Lang::e('touch.bar') ?>" data-touchbar hidden>
      <button type="button" class="pc-touchbtn btn-line btn-xs-cc" data-touch="add" aria-pressed="false" title="<?= Lang::e('touch.add.title') ?>"><i class="bi bi-plus-square" aria-hidden="true"></i> <?= Lang::e('touch.add') ?></button>
      <button type="button" class="pc-touchbtn btn-line btn-xs-cc" data-touch="step" aria-pressed="false" title="<?= Lang::e('touch.step.title') ?>" hidden><i class="bi bi-arrow-clockwise" aria-hidden="true"></i> <?= Lang::e('touch.step') ?></button>
      <button type="button" class="pc-touchbtn btn-line btn-xs-cc" data-touch="done" title="<?= Lang::e('touch.done.title') ?>" hidden><i class="bi bi-check2" aria-hidden="true"></i> <?= Lang::e('touch.done') ?></button>
      <button type="button" class="pc-touchbtn btn-line btn-xs-cc" data-touch="esc" title="<?= Lang::e('touch.esc.title') ?>"><i class="bi bi-x-lg" aria-hidden="true"></i> <?= Lang::e('touch.esc') ?></button>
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
      <div class="pc-actions" data-param-form-bar><button type="button" class="pc-btn btn-line btn-xs-cc" data-param-form-open aria-expanded="false" title="<?= Lang::e('pform.open.title') ?>"><i class="bi bi-ui-checks" aria-hidden="true"></i> <?= Lang::e('pform.open') ?></button></div><?php /* 0.16 MW.1419: the parameter form */ ?>
      <div class="pc-block pc-pform" data-param-form hidden></div>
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
    <select class="pc-select pc-unit-switch" data-unit-switch aria-label="<?= Lang::e('pc.units.switch') ?>" title="<?= Lang::e('pc.units.switch.title') ?>">
      <?php foreach (['mm', 'cm', 'm', 'ft', 'in', 'infrac', 'ftin'] as $__u): ?><option value="<?= $__u ?>"><?= Lang::e('pc.units.' . $__u) ?></option><?php endforeach; ?>
      <option value="own-new"><?= Lang::e('pc.units.own_new') ?></option>
    </select>
    <select class="pc-select pc-unit-switch" data-unit-places aria-label="<?= Lang::e('pc.units.places') ?>" title="<?= Lang::e('pc.units.places.title') ?>">
      <option value=""><?= Lang::e('pc.units.places.auto') ?></option>
      <?php foreach ([0, 1, 2, 3, 4] as $__n): ?><option value="<?= $__n ?>"><?= Lang::e('pc.units.places.n', ['n' => $__n]) ?></option><?php endforeach; ?>
    </select>
    <span class="pc-chip" data-kernel title="<?= Lang::e('ui.status.kernel.title') ?>"></span>
    <span class="pc-chip" data-bim-link hidden></span>
    <span class="pc-chip" data-build-state></span>
  </footer>
</main>
