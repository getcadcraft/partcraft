<?php
// SPDX-License-Identifier: Apache-2.0
/**
 * settings.inc — PartCraft's own panel of the Settings dialog (core/components/app-settings.inc includes it as the
 * "PartCraft" tab). partcraft.js reads and stores the fields (localStorage partcraft.settings), syncs them each time the
 * dialog opens and resets them on "cc-settings-reset".
 *   orbit     left (default: left-drag turns the view, right or middle drag pans) / middle (middle-drag turns,
 *             Shift + middle or right drag pans, the left button only picks)
 *   scroll    auto (default) / mouse (the wheel zooms) / trackpad (two fingers turn the view, Shift pans, pinch zooms;
 *             in a sketch two fingers pan)
 *   autorel   add relations while sketching (default on): coincident where a click snaps to a point or a curve,
 *             horizontal / vertical for nearly level lines
 *   dimdraw   dimension as you draw (default on; 0.6 PU.1): sizes typed while drawing a line, rectangle, circle or arc become
 *             driving dimensions (sketchview.js dimDraw)
 *   corner    corner indicator: view cube (default) / axis icon / none (viewcube.js)
 *   bed       the 3D printer's bed, width × depth × height in mm (empty = not checked; 0.5 SG.4): Check for 3D printing
 *             warns when a part is larger
 *   markmenu  marking menu (default off; 0.13 MW.22): on/off, open by right-click or key only, and per context (view, face, edge,
 *             sketch) eight direction slots, each a command; stored in the same localStorage entry as the rest (markMenu, markOpen, markRings)
 *   threads   solver threads: automatic (default: logical processors − 1, at most 16) or a count (pool.js; used only when the
 *             page is cross-origin isolated — partcraft.js fills in data-pc-threads-state)
 */
?>
<fieldset data-sec-group="view" data-sec-group-label="<?= Lang::e('set.group.view') ?>" class="shell-set" data-pc-settings>
  <legend><?= Lang::e('ui.settings.orbit') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('ui.settings.orbit') ?>">
    <label><input type="radio" name="pcOrbit" value="left"> <i class="bi bi-mouse2" aria-hidden="true"></i> <?= Lang::e('ui.settings.orbit.left') ?></label>
    <label><input type="radio" name="pcOrbit" value="middle"> <i class="bi bi-mouse3" aria-hidden="true"></i> <?= Lang::e('ui.settings.orbit.middle') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.orbit.hint') ?></p>
</fieldset>
<fieldset data-sec-group="view" class="shell-set">
  <legend><?= Lang::e('ui.settings.scroll') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('ui.settings.scroll') ?>">
    <label><input type="radio" name="pcScroll" value="auto"> <i class="bi bi-magic" aria-hidden="true"></i> <?= Lang::e('ui.settings.scroll.auto') ?></label>
    <label><input type="radio" name="pcScroll" value="mouse"> <i class="bi bi-mouse" aria-hidden="true"></i> <?= Lang::e('ui.settings.scroll.mouse') ?></label>
    <label><input type="radio" name="pcScroll" value="trackpad"> <i class="bi bi-hand-index" aria-hidden="true"></i> <?= Lang::e('ui.settings.scroll.trackpad') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.scroll.hint') ?></p>
</fieldset>
<fieldset data-sec-group="view" class="shell-set">
  <legend><?= Lang::e('ui.settings.corner') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('ui.settings.corner') ?>">
    <label><input type="radio" name="pcCorner" value="cube"> <i class="bi bi-box" aria-hidden="true"></i> <?= Lang::e('ui.settings.corner.cube') ?></label>
    <label><input type="radio" name="pcCorner" value="axes"> <i class="bi bi-arrows-move" aria-hidden="true"></i> <?= Lang::e('ui.settings.corner.axes') ?></label>
    <label><input type="radio" name="pcCorner" value="none"> <i class="bi bi-slash-circle" aria-hidden="true"></i> <?= Lang::e('ui.settings.corner.none') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.corner.hint') ?></p>
</fieldset>
<fieldset data-sec-group="edit" data-sec-group-label="<?= Lang::e('set.group.edit') ?>" class="shell-set">
  <legend><?= Lang::e('ui.settings.sketching') ?></legend>
  <label class="shell-check"><input type="checkbox" name="pcAutoRel"> <?= Lang::e('ui.settings.autorel') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.autorel.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="pcDimDraw"> <?= Lang::e('ui.settings.dimdraw') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.dimdraw.hint') ?></p>
</fieldset>
<fieldset data-sec-group="edit" class="shell-set" data-pc-markmenu>
  <legend><?= Lang::e('ui.settings.markmenu') ?></legend>
  <label class="shell-check"><input type="checkbox" name="pcMarkMenu"> <?= Lang::e('ui.settings.markmenu.on') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.markmenu.hint') ?></p>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('ui.settings.markmenu.open') ?>">
    <label><input type="radio" name="pcMarkOpen" value="right"> <i class="bi bi-mouse2" aria-hidden="true"></i> <?= Lang::e('ui.settings.markmenu.open.right') ?></label>
    <label><input type="radio" name="pcMarkOpen" value="key"> <i class="bi bi-keyboard" aria-hidden="true"></i> <?= Lang::e('ui.settings.markmenu.open.key') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.markmenu.open.hint') ?></p>
  <div data-pc-mm-editor>
    <div class="shell-row">
      <label for="pcMarkCtx"><?= Lang::e('ui.settings.markmenu.ring') ?></label>
      <select id="pcMarkCtx" name="pcMarkCtx" class="select-cc">
        <option value="view"><?= Lang::e('markmenu.ctx.view') ?></option>
        <option value="face"><?= Lang::e('markmenu.ctx.face') ?></option>
        <option value="edge"><?= Lang::e('markmenu.ctx.edge') ?></option>
        <option value="sketch"><?= Lang::e('markmenu.ctx.sketch') ?></option>
      </select>
      <button type="button" class="btn-line btn-sm-cc" style="width:auto;flex:none" data-pc-mm-reset><?= Lang::e('ui.settings.markmenu.reset') ?></button>
    </div>
    <div data-pc-mm-grid style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:8px"></div>
    <p class="shell-hint-text"><?= Lang::e('ui.settings.markmenu.slots.hint') ?></p>
  </div>
</fieldset>
<fieldset data-sec-group="machine" data-sec-group-label="<?= Lang::e('set.group.machine') ?>" class="shell-set">
  <legend><?= Lang::e('ui.settings.threads') ?></legend>
  <div class="shell-row">
  <label for="pcThreads"><?= Lang::e('ui.settings.threads.label') ?></label>
  <select id="pcThreads" name="pcThreads" class="select-cc">
    <option value="auto"><?= Lang::e('ui.settings.threads.auto') ?></option>
    <option value="1"><?= Lang::e('ui.settings.threads.one') ?></option>
    <option value="2">2</option>
    <option value="3">3</option>
    <option value="4">4</option>
    <option value="6">6</option>
    <option value="8">8</option>
    <option value="12">12</option>
    <option value="16">16</option>
  </select>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.threads.hint') ?> <span data-pc-threads-state></span></p>
</fieldset>
<fieldset data-sec-group="machine" class="shell-set">
  <legend><?= Lang::e('ui.settings.bed') ?></legend>
  <div class="shell-row pc-bed" role="group" aria-label="<?= Lang::e('ui.settings.bed.label') ?>">
    <span><?= Lang::e('ui.settings.bed.label') ?></span>
    <label><?= Lang::e('ui.settings.bed.x') ?> <input type="number" name="pcBedX" min="10" max="5000" step="1" inputmode="numeric"></label>
    <label><?= Lang::e('ui.settings.bed.y') ?> <input type="number" name="pcBedY" min="10" max="5000" step="1" inputmode="numeric"></label>
    <label><?= Lang::e('ui.settings.bed.z') ?> <input type="number" name="pcBedZ" min="10" max="5000" step="1" inputmode="numeric"></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.bed.hint') ?></p>
</fieldset>
<?php /* AI assistants and scripts (0.7 AS.4, session assistants): host.js fills this with Settings › Assistants (off by default) */ ?>
<div data-sec-group="help" data-sec-group-label="<?= Lang::e('set.group.help') ?>" data-assistants-settings></div>
