<?php
// SPDX-License-Identifier: Apache-2.0
/**
 * settings.inc — PartCraft's own panel of the Settings dialog (core/components/app-settings.inc includes it as the
 * "PartCraft" tab). partcraft.js reads and stores the fields (localStorage partcraft.settings), syncs them each time the
 * dialog opens and resets them on "cc-settings-reset".
 *   orbit     left (default: left-drag turns the view, right or middle drag pans) / middle (middle-drag turns,
 *             Shift + middle or right drag pans, the left button only picks)
 *   moving    (0.14 MW.185) turning style, the three speeds, the set of mouse buttons, two fingers, the step (view-turn.js)
 *   scroll    auto (default) / mouse (the wheel zooms) / trackpad (two fingers turn the view, Shift pans, pinch zooms;
 *             in a sketch two fingers pan)
 *   autorel   add relations while sketching (default on): coincident where a click snaps to a point or a curve,
 *             horizontal / vertical for nearly level lines
 *   stepMm    (MW.1740, default off) STEP files stay in millimeters instead of the part's or assembly's unit (step-unit.js)
 *   dimdraw   dimension as you draw (default on; 0.6 PU.1): sizes typed while drawing a line, rectangle, circle or arc become
 *             driving dimensions (sketchview.js dimDraw)
 *   steppreview  pointing at a history step shows the part as that step left it (default on with a mouse, off on touch; 0.14 MW.257)
 *   corner    corner indicator: view cube (default) / axis icon / none (viewcube.js)
 *   bed       the 3D printer's bed, width × depth × height in mm (empty = not checked; 0.5 SG.4): Check for 3D printing
 *             warns when a part is larger
 *   printlists (0.14 MW.369) named printers (bed, shape, origin, nozzles, kind) and print materials, saved to a file of our own
 *             (print-lists.js, print-lists-ui.js; localStorage partcraft.printlists); the bed above is the first printer, "My printer"
 *   markmenu  marking menu (default off; 0.13 MW.22): on/off, open by right-click or key only, and per context (view, face, edge,
 *             sketch) eight direction slots, each a command; stored in the same localStorage entry as the rest (markMenu, markOpen, markRings)
 *   profiles  (0.14 MW.479) named copies of the settings above, applied in one click, exported and imported as a file
 *             (settings-profiles.js, settings-profiles-ui.js; localStorage partcraft.settings.profiles)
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
<?php /* 0.15 MW.856: partcraft.js fills and stores this */ ?>
<fieldset data-sec-group="view" class="shell-set" data-pc-hover>
  <legend><?= Lang::e('mw856.hover.legend') ?></legend>
  <div class="shell-row">
    <label for="pcHoverEdge"><?= Lang::e('mw856.hover.label') ?></label>
    <input type="range" id="pcHoverEdge" name="pcHoverEdge" min="0" max="14" step="1" value="0">
    <output class="tabular" for="pcHoverEdge" data-pc-hover-out></output>
  </div>
  <p class="shell-hint-text"><?= Lang::e('mw856.hover.hint') ?></p>
  <?php /* 0.16 MW.898 */ ?>
  <label class="shell-check"><input type="checkbox" name="pcHiddenHover"> <?= Lang::e('mw898.label') ?></label>
  <p class="shell-hint-text"><?= Lang::e('mw898.hint') ?></p>
  <?php /* 0.16 MW.1069 */ ?>
  <label class="shell-check"><input type="checkbox" name="pcSizesOnClick"> <?= Lang::e('mw1069.label') ?></label>
  <p class="shell-hint-text"><?= Lang::e('mw1069.hint') ?></p>
</fieldset>
<?php /* 0.14 MW.185: view-turn-ui.js fills and stores these */ ?>
<fieldset data-sec-group="view" class="shell-set" data-pc-move>
  <legend><?= Lang::e('ui.settings.move') ?></legend>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('ui.settings.move.style') ?>">
    <label><input type="radio" name="pcTurnStyle" value="upright"> <i class="bi bi-arrow-up-square" aria-hidden="true"></i> <?= Lang::e('ui.settings.move.style.upright') ?></label>
    <label><input type="radio" name="pcTurnStyle" value="free"> <i class="bi bi-globe" aria-hidden="true"></i> <?= Lang::e('ui.settings.move.style.free') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.move.style.hint') ?></p>
  <div class="shell-row">
    <label for="pcTurnSpeed"><?= Lang::e('ui.settings.move.turnspeed') ?></label>
    <input type="range" id="pcTurnSpeed" name="pcTurnSpeed" min="0.25" max="4" step="0.25">
    <output class="tabular" for="pcTurnSpeed" data-pc-speed="pcTurnSpeed"></output>
  </div>
  <div class="shell-row">
    <label for="pcPanSpeed"><?= Lang::e('ui.settings.move.panspeed') ?></label>
    <input type="range" id="pcPanSpeed" name="pcPanSpeed" min="0.25" max="4" step="0.25">
    <output class="tabular" for="pcPanSpeed" data-pc-speed="pcPanSpeed"></output>
  </div>
  <div class="shell-row">
    <label for="pcZoomSpeed"><?= Lang::e('ui.settings.move.zoomspeed') ?></label>
    <input type="range" id="pcZoomSpeed" name="pcZoomSpeed" min="0.25" max="4" step="0.25">
    <output class="tabular" for="pcZoomSpeed" data-pc-speed="pcZoomSpeed"></output>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.move.speed.hint') ?></p>
  <div class="shell-row">
    <label for="pcMouseSet"><?= Lang::e('ui.settings.move.set') ?></label>
    <select id="pcMouseSet" name="pcMouseSet" class="select-cc">
      <option value="partcraft"><?= Lang::e('ui.settings.move.set.partcraft') ?></option>
      <option value="right"><?= Lang::e('ui.settings.move.set.right') ?></option>
      <option value="middle"><?= Lang::e('ui.settings.move.set.middle') ?></option>
      <option value="both"><?= Lang::e('ui.settings.move.set.both') ?></option>
      <option value="click"><?= Lang::e('ui.settings.move.set.click') ?></option>
      <option value="own"><?= Lang::e('ui.settings.move.set.own') ?></option>
    </select>
  </div>
  <div data-pc-own hidden>
    <div class="shell-row">
      <label for="pcOwn_left"><?= Lang::e('ui.settings.move.own.left') ?></label>
      <select id="pcOwn_left" name="pcOwn_left" class="select-cc"><option value="orbit"><?= Lang::e('ui.settings.move.act.orbit') ?></option><option value="pan"><?= Lang::e('ui.settings.move.act.pan') ?></option><option value="zoom"><?= Lang::e('ui.settings.move.act.zoom') ?></option><option value="none"><?= Lang::e('ui.settings.move.act.none') ?></option></select>
    </div>
    <div class="shell-row">
      <label for="pcOwn_middle"><?= Lang::e('ui.settings.move.own.middle') ?></label>
      <select id="pcOwn_middle" name="pcOwn_middle" class="select-cc"><option value="orbit"><?= Lang::e('ui.settings.move.act.orbit') ?></option><option value="pan"><?= Lang::e('ui.settings.move.act.pan') ?></option><option value="zoom"><?= Lang::e('ui.settings.move.act.zoom') ?></option><option value="none"><?= Lang::e('ui.settings.move.act.none') ?></option></select>
    </div>
    <div class="shell-row">
      <label for="pcOwn_right"><?= Lang::e('ui.settings.move.own.right') ?></label>
      <select id="pcOwn_right" name="pcOwn_right" class="select-cc"><option value="orbit"><?= Lang::e('ui.settings.move.act.orbit') ?></option><option value="pan"><?= Lang::e('ui.settings.move.act.pan') ?></option><option value="zoom"><?= Lang::e('ui.settings.move.act.zoom') ?></option><option value="none"><?= Lang::e('ui.settings.move.act.none') ?></option></select>
    </div>
  </div>
  <p class="shell-hint-text" data-pc-map-words aria-live="polite"></p>
  <p class="shell-hint-text" data-pc-old-off hidden><?= Lang::e('ui.settings.move.set.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="pcAboutSel"> <?= Lang::e('ui.settings.move.about_sel') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.move.about_sel.hint') ?></p>
  <div class="shell-row"><span><?= Lang::e('ui.settings.move.two') ?></span></div>
  <div class="shell-seg" role="radiogroup" aria-label="<?= Lang::e('ui.settings.move.two') ?>">
    <label><input type="radio" name="pcTouchTwo" value="pan"> <i class="bi bi-arrows-move" aria-hidden="true"></i> <?= Lang::e('ui.settings.move.two.pan') ?></label>
    <label><input type="radio" name="pcTouchTwo" value="turn"> <i class="bi bi-arrow-repeat" aria-hidden="true"></i> <?= Lang::e('ui.settings.move.two.turn') ?></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.move.two.hint') ?></p>
  <div class="shell-row">
    <label for="pcTurnStep"><?= Lang::e('ui.settings.move.step') ?></label>
    <select id="pcTurnStep" name="pcTurnStep" class="select-cc">
      <option value="0"><?= Lang::e('ui.settings.move.step.off') ?></option>
      <option value="5">5°</option>
      <option value="10">10°</option>
      <option value="15">15°</option>
      <option value="30">30°</option>
      <option value="45">45°</option>
      <option value="90">90°</option>
    </select>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.move.step.hint') ?></p>
  <div class="shell-row"><?php /* MW.664 */ ?>
    <label for="pcRollStep"><?= Lang::e('ui.settings.move.roll') ?></label>
    <select id="pcRollStep" name="pcRollStep" class="select-cc">
      <option value="5">5°</option>
      <option value="10">10°</option>
      <option value="15">15°</option>
      <option value="30">30°</option>
      <option value="45">45°</option>
      <option value="90">90°</option>
    </select>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.move.roll.hint') ?></p>
  <button type="button" class="btn-line btn-sm-cc" style="width:auto" data-pc-move-reset><?= Lang::e('ui.settings.move.reset') ?></button>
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
<fieldset data-sec-group="view" class="shell-set">
  <legend><?= Lang::e('ui.settings.history') ?></legend>
  <label class="shell-check"><input type="checkbox" name="pcStepPreview"> <?= Lang::e('ui.settings.steppreview') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.steppreview.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="pcCombinePreview"> <?= Lang::e('ui.settings.combinepreview') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.combinepreview.hint') ?></p>
</fieldset>
<fieldset data-sec-group="edit" class="shell-set">
  <legend><?= Lang::e('openlink.set.title') ?></legend>
  <button type="button" class="pc-btn btn-line btn-xs-cc" data-open-link-clear><?= Lang::e('openlink.set.clear') ?></button>
  <p class="shell-hint-text"><?= Lang::e('openlink.set.hint') ?></p>
</fieldset>
<fieldset data-sec-group="edit" data-sec-group-label="<?= Lang::e('set.group.edit') ?>" class="shell-set">
  <legend><?= Lang::e('ui.settings.sketching') ?></legend>
  <label class="shell-check"><input type="checkbox" name="pcAutoRel"> <?= Lang::e('ui.settings.autorel') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.autorel.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="pcOfferDefine"> <?= Lang::e('define.setting') ?></label>
  <p class="shell-hint-text"><?= Lang::e('define.setting.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="pcSketchMarks"> <?= Lang::e('app.tree.sk_marks') ?></label>
  <p class="shell-hint-text"><?= Lang::e('app.tree.sk_marks.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="pcDimDraw"> <?= Lang::e('ui.settings.dimdraw') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.dimdraw.hint') ?></p>
  <label class="shell-check"><input type="checkbox" name="pcNewAsk"> <?= Lang::e('mw392.setting') ?></label>
  <p class="shell-hint-text"><?= Lang::e('mw392.setting.hint') ?></p>
</fieldset>
<fieldset data-sec-group="edit" class="shell-set">
  <legend><?= Lang::e('ui.settings.typing') ?></legend>
  <label class="shell-check"><input type="checkbox" name="pcDecimalComma"> <?= Lang::e('ui.settings.decimal_comma') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.decimal_comma.hint') ?></p>
</fieldset>
<?php /* MW.1740: step-unit.js */ ?>
<fieldset data-sec-group="edit" class="shell-set">
  <legend><?= Lang::e('ui.settings.stepmm') ?></legend>
  <label class="shell-check"><input type="checkbox" name="pcStepMm"> <?= Lang::e('ui.settings.stepmm.label') ?></label>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.stepmm.hint') ?></p>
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
<?php /* 0.16 MW.995: gfx-card.js; partcraft.js fills the lines */ ?>
<fieldset data-sec-group="machine" class="shell-set" data-pc-gfx>
  <legend><?= Lang::e('ui.settings.gfx') ?></legend>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.gfx.hint') ?></p>
  <div class="shell-row">
  <label for="pcGfx"><?= Lang::e('ui.settings.gfx.label') ?></label>
  <select id="pcGfx" name="pcGfx" class="select-cc">
    <option value="auto"><?= Lang::e('ui.settings.gfx.auto') ?></option>
    <option value="high"><?= Lang::e('ui.settings.gfx.high') ?></option>
    <option value="low"><?= Lang::e('ui.settings.gfx.low') ?></option>
  </select>
  </div>
  <p class="shell-hint-text" data-pc-gfx-state style="overflow-wrap:anywhere"></p>
  <p class="shell-hint-text" data-pc-gfx-reload role="status" hidden><?= Lang::e('app.settings.gfx_reload') ?></p>
  <p class="shell-hint-text" data-pc-gfx-declined hidden><?= Lang::e('app.settings.gfx_declined') ?></p>
</fieldset>
<fieldset data-sec-group="machine" class="shell-set">
  <legend><?= Lang::e('ui.settings.bed') ?></legend>
  <div class="shell-row pc-bed" role="group" aria-label="<?= Lang::e('ui.settings.bed.label') ?>">
    <span><?= Lang::e('ui.settings.bed.label') ?></span>
    <label><?= Lang::e('ui.settings.bed.x') ?> <input type="number" class="field-cc" name="pcBedX" min="10" max="5000" step="1" inputmode="numeric"></label>
    <label><?= Lang::e('ui.settings.bed.y') ?> <input type="number" class="field-cc" name="pcBedY" min="10" max="5000" step="1" inputmode="numeric"></label>
    <label><?= Lang::e('ui.settings.bed.z') ?> <input type="number" class="field-cc" name="pcBedZ" min="10" max="5000" step="1" inputmode="numeric"></label>
  </div>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.bed.hint') ?></p>
</fieldset>
<?php /* 0.14 MW.369: print-lists-ui.js fills the printer and print material lists */ ?>
<fieldset data-sec-group="machine" class="shell-set" data-pc-printlists-set>
  <legend><?= Lang::e('ui.settings.printlists') ?></legend>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.printlists.hint') ?></p>
  <div data-pc-printlists></div>
</fieldset>
<?php /* 0.14 MW.479: settings-profiles-ui.js fills the list and keeps the profiles */ ?>
<fieldset data-sec-group="machine" class="shell-set" data-pc-profiles>
  <legend><?= Lang::e('ui.settings.profiles') ?></legend>
  <p class="shell-hint-text"><?= Lang::e('ui.settings.profiles.hint') ?></p>
  <div class="shell-row" style="display:flex;flex-wrap:wrap;align-items:center;gap:.4rem">
    <label for="pcProfName"><?= Lang::e('profiles.name') ?></label>
    <input type="text" class="field-cc" id="pcProfName" data-pc-prof-name maxlength="60" autocomplete="off">
    <button type="button" class="btn-line btn-sm-cc" style="width:auto;flex:none" data-pc-prof-save><?= Lang::e('profiles.btn.save') ?></button>
  </div>
  <p class="shell-hint-text" data-pc-prof-empty><?= Lang::e('profiles.empty') ?></p>
  <ul class="pc-prof-list" style="list-style:none;margin:0;padding:0" data-pc-prof-list></ul>
  <div data-pc-prof-pending hidden role="group"></div>
  <div class="shell-row" style="display:flex;flex-wrap:wrap;align-items:center;gap:.4rem">
    <button type="button" class="btn-line btn-sm-cc" style="width:auto;flex:none" data-pc-prof-import><?= Lang::e('profiles.btn.import') ?></button>
    <button type="button" class="btn-line btn-sm-cc" style="width:auto;flex:none" data-pc-prof-exportall><?= Lang::e('profiles.btn.exportall') ?></button>
    <button type="button" class="btn-line btn-sm-cc" style="width:auto;flex:none" data-pc-prof-undo hidden><?= Lang::e('profiles.btn.undo') ?></button>
    <input type="file" accept=".json,application/json" hidden data-pc-prof-file>
  </div>
  <p class="shell-hint-text" role="status" aria-live="polite" data-pc-prof-msg></p>
</fieldset>
<?php /* AI assistants and scripts (0.7 AS.4, session assistants): host.js fills this with Settings › Assistants (off by default) */ ?>
<div data-sec-group="help" data-sec-group-label="<?= Lang::e('set.group.help') ?>" data-assistants-settings></div>
