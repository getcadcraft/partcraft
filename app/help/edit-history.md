---
title: Change a part through its history
summary: Edit features and sketches after the fact, suppress, roll back, insert features earlier, reorder, rename and delete, and undo any of it.
section: tasks
order: 90
keywords: history, feature tree, design tree, edit feature, edit sketch, suppress, unsuppress, rollback, roll back, roll forward, reorder, drag to reorder, move feature, step preview, hover a step, delete, rename, undo, redo, rebuild, regenerate, parent child, large part, many features, slow rebuild, 750 features
---

A PartCraft part is its history: the list of planes, sketches and features on the left. PartCraft rebuilds the solid from the top of that list every time something changes. Changing a number early in the list changes everything built on it.

## Edit a feature

1. Click the feature in the history (or the sketch indented under it).
2. Change its settings in the right panel. Each change rebuilds at once.

There is no OK or Cancel: every change is applied. If you do not like it, press {{key:Mod+Z}}.

## Change which edges or faces a fillet, chamfer or shell uses

Double-click the feature in the history, or select it and choose {{ui:Pick edges}} (or {{ui:Pick faces}}). Click edges or faces to add or drop them, then {{ui:Done}} or {{key:Esc}}. See [Round, bevel and hollow](topic:fillet-chamfer-shell).

## Edit a sketch

1. Double-click the sketch in the history, or select it and choose {{ui:Edit sketch}} in the right panel (or {{ui:Sketch}} in the toolbar).
2. The part goes back to how it was when the sketch was made: features after it are hidden while you edit.
3. Change the geometry, relations or dimensions.
4. Close the sketch. The whole part rebuilds with the change.

To change only a size, you do not need to open the sketch. Select the feature or the sketch and change the number under **Sketch dimensions** (or **Driving dimensions**) in the right panel. See [Change sizes without opening the sketch](topic:change-sizes).

## Open the sketch of a face

In the lab build. Right-click a face of the part and choose **Edit the sketch of this face**: the sketch the face's feature was made from opens (the sketch an extrude, cut or revolve reads). A sweep or loft reads several, so each is listed by name. {{key:Shift}} + double-click a face does the same, and so does **Edit the sketch of the selected face** in the Edit menu and the command search. A face made by a feature with no sketch, such as a fillet, a chamfer, a shell, a ready shape or an opened file, has no menu entry, and Shift + double-click says which feature it comes from. Where a part's faces carry no names, the status line says they cannot be traced.

## When a feature fails

If a change makes a feature impossible, PartCraft builds everything else and marks the problem:

- the feature shows **⚠ error** in the history, and its message is at the top of its right panel (hover the row to read it too);
- features that need it show **⚠ not built**, with "Needs Extrude2, which is failing.";
- the status bar chip says "1 feature failing".

Fix the cause (or undo), and the part builds again. Common messages and what to do are in [Troubleshooting](topic:troubleshooting).

## Suppress a feature

Suppressing switches a feature off without deleting it: useful to try a part without a hole or a pattern.

1. Select the feature.
2. Choose {{ui:Suppress}}. Its row shows **off**. Features that need it are not built either.
3. Choose {{ui:Unsuppress}} to switch it back on.

To let the parameters decide, type a condition such as `holes > 0` in {{ui:Build when}} under the feature's settings. While it is false the feature is skipped as a suppressed one is, and its row is dimmed with a mark. See [Drive a part with parameters](topic:parameters).

## Roll back

Rolling back builds the part only up to a point, so you can see it as it was, or add a feature earlier in the history.

1. Select a feature and choose {{ui:Roll back to here}}. That feature and every one below it are grayed and not built. A **Rollback bar · roll forward** row marks the place.
2. Any feature you add now goes in **at the bar**, before the grayed ones.
3. Click **Rollback bar · roll forward** to build everything again.

The rollback position is saved in the file.

## Reorder features

Drag a step in the history with a mouse or pen. A line shows where it will land: above the row under the pointer when you are over its top half, below it over the bottom half. Let go and the part rebuilds in the new order, as one undo step. If a step would end up above something it uses, nothing moves and the status bar says why. A step that is allowed to move but can no longer be built there (a cut with nothing yet to cut) is marked as failing: see **When a feature fails** above. A step dropped between two steps of a folder joins that folder. Steps are dragged one at a time, and not while a search or filter is on.

Without dragging (and on a touch screen):

1. Select the feature.
2. Choose {{ui:Move up}} or {{ui:Move down}}, or, with its history row focused, press {{key:Alt+Up}} or {{key:Alt+Down}}.

A feature can never move above something it uses. The button is grayed, and hovering it (or trying the key) gives the reason, for example "Extrude2 uses Sketch2, so Sketch2 has to come first."

What a feature uses: its sketch; the face its sketch sits on; the features a pattern or mirror copies; a sketch line or revolve used as a direction or axis.

## See a step by pointing at it

Rest the pointer on a step in the history. After a moment the part as that step left it is drawn in green over the model, see-through, so you can see what is inside. Move away, click or press a key and it goes. It changes nothing: not the part, not the rollback bar and not the undo list.

A step that would take more than a fraction of a second to build shows nothing; so does a step before there is any solid, and a part whose features up to there need an exact kernel. To switch the preview off, open Settings, PartCraft, and clear **Show a step when pointing at it in the history**. It is off to begin with on a touch screen.

To look back through the whole history with a slider, and to save or export a past step without changing the part, see [Roll back and forward](topic:rollback).

## Delete a feature

1. Select the feature and choose {{ui:Delete}} in the right panel or the toolbar, or press {{key:Delete}}.
2. If other features use it, PartCraft asks: "Extrude3, Hole1 use Extrude1 and will be deleted too." Choose {{ui:Delete all}} or {{ui:Cancel}}.

Deleting a feature does not delete its sketch: the sketch reappears in the view as an unused sketch, ready for another feature. Delete the sketch separately if you do not need it.

## Bring a deleted item back

Undo only reaches back through this visit. {{ui:Deleted items}} (Edit menu, under the three dots) reaches further: it lists what you deleted from the part, newest first, with its name, its kind and when, and the features that went along with it.

1. Choose {{ui:Deleted items}}.
2. Choose {{ui:Restore}} on the line you want. The feature comes back in the place it had in the history, with the features that were deleted along with it, and the rollback bar stays after the same feature as before. A restored feature that no longer fits (for example a fillet whose edge is gone) comes back marked as failing, like any other feature that fails.
3. {{ui:Remove}} drops one line from the list; {{ui:Empty the list}} clears it. Each of these is one undo step.

The list is saved in the file, so a feature deleted yesterday can come back today without undoing the work done since. It holds the last 50 deletions. An older version of PartCraft opens the file and simply does not show the list. If an item needs a feature that was deleted earlier, Restore says which one to bring back first. A very large feature (a big imported mesh) is not kept in the list: undo still brings it back in the same visit.

## Play the history, and rebuild everything

{{ui:Play the history}} (Edit menu, under the three dots) shows how the part was made: the rollback bar goes back to nothing built and walks forward one step about every second, and the part grows in the view. The status line says which step it is on. Choose {{ui:Play the history}} again to stop: the bar stays at that step, so you can drag it from there, or play on from it. When the last step is built the bar returns to "everything built". Playing is one undo step, so {{key:Ctrl+Z}} puts the bar back where it was before.

{{ui:Rebuild everything}} (same menu) forgets every part built earlier, including the saved results of unchanged steps, and builds the whole history again from the first step. Use it when something looks wrong and you want to be sure the picture comes from the steps alone. The part and its file do not change, and the status line says how many steps were built.

Playing moves the rollback bar and the bar is saved in the file: stop or finish before you save if you want the file to open with everything built.

## Rename

Select the feature and type a new **Name** at the bottom of the right panel (up to 60 characters). The part's own name is in the right panel when nothing is selected.

## Folders

A long history is easier to read when steps that belong together sit in one folder.

1. Click a step, then Shift-click another to select the steps between them, or Ctrl-click (⌘-click on a Mac) to add or remove single steps. A bar above the list shows how many are selected. {{key:Mod+C}} and {{key:Mod+V}} copy and paste the selected steps as a group ([Copy, paste and duplicate](topic:copy-paste)).
2. Choose {{ui:Group}}. Only steps that follow one another can be grouped; if the selection has a gap, the button is off and the bar says which step is in between. A step that is already in a folder cannot join another one (folders do not nest).
3. Type a name and press {{key:Enter}}. To rename later, double-click the folder or press {{key:F2}} on it.

The folder row has an arrow that folds it, the number of steps inside, and buttons to switch every step inside off or on, to ungroup (the steps stay, the folder goes) and to delete (the steps go too: PartCraft asks first). If a step inside has an error or a warning, the folder row shows a flag, so a folded folder never hides a failure. Fold and unfold also work with {{key:Left}} and {{key:Right}}.

With several steps selected, the bar also has {{ui:Move up}} and {{ui:Move down}}: the selected steps move one place together, in one undo step. If any of them cannot go there (a later step uses it), nothing moves and the bar says why.

A folder only changes how the list looks. It never changes the order the part is built in, and the volume and the model are the same with a folder open, folded or removed. To move a step into a folder, drag it onto the folder when it is right beside it; to take the first or last step out, drag it onto its own folder. Moving, deleting or adding steps near a folder keeps the folder to the steps that still follow one another. Every one of these is one undo step; folding is not.

Folders are saved in the part file. An older PartCraft opens the part and shows the steps without the folders. If a file's folders do not match its steps, PartCraft leaves the broken folder out and says so when it opens the file.

## Find steps

The box above the list finds steps by name; it also matches the names of dimensions in a step's sketch. Beside it, {{ui:Filter}} narrows the list:

- **Errors and warnings**: steps that failed or warn.
- **Suppressed**: steps that are switched off.
- **Sketches**: sketches only.
- **Uses a parameter**: steps with a size or equation that names a parameter, or whose sketch does. Pick a parameter in the list to see only the steps that use it.
- **Steps of one body**: the steps that made one body; pick it in the list under the check box. See below.

Filters work together, and with the text you type: a step must meet all of them. While a filter is on, the list says "n of m steps", and a folder with a match inside is shown open (its saved state does not change). Press {{key:Esc}} to clear the text and the filters.

Type `*` for any run of characters and `?` for one character, for example `cut*` or `Sketch ?`. With a wildcard the pattern must fit the whole name; without one the text is found as a piece of the name, as before. Capitals and accents do not matter. Several words separated by spaces must all match. To search for a star or question mark itself, put a backslash before it (`\*`). Under the box, "Steps found: n" tells how many match, and {{ui:Select all matches}} (or {{key:Enter}} in the box) selects them all, ready for the bar's Suppress, Group or Delete.

## Show only the steps of one body

This is in the lab build, for 0.15. It works on a part built by Exact Solids, the add-on that also gives a part several bodies.

Right-click a body in the view, or its row in the part panel's body list, and choose {{ui:Show its steps}} (each row also has a button with that name). {{ui:Filter}} › **Steps of one body** does the same. The list then holds only the sketches, reference features and features that made that body, inside their folders, and the line under the search box names the body. {{ui:Show all steps}} or {{key:Esc}} in the box brings the whole history back. Nothing in the part changes, and it is not an undo step.

- A step that joins two bodies belongs to the body that comes out, together with the earlier steps of both. So does a Combine that cuts or intersects with another body.
- A copy (a pattern or mirror of a body, a piece of a split) lists the steps of the body it was made from, and the step that made the copy.
- A step that works on several bodies at once, such as a hole through two of them, is listed for each.
- A step that changed no body is not listed: suppressed, rolled back or failed steps, and sketches and reference features that no listed step uses.
- If a later change joins the body into another or deletes it, the filter lets go and says so.

The list is worked out from what the last rebuild did, not from names.

### Several bodies, and a word on each step

This is in the lab build, for 0.16. Ctrl-click (⌘-click on a Mac) a face of each body you want, then right-click one of them in the view and choose {{ui:Show their steps}}. The same button is above the body list while two or more bodies are picked. The list holds the steps of all of them together, and the line under the search box names up to three of the bodies and says "and n more". If a picked body is later joined away or deleted, the filter keeps the others and lets go only when none is left.

While this filter is on, each step carries a short word after its name, so you can tell what it did to those bodies. A step that did the same to several of them says how many ("made 2"), and a step that did different things lists them ("made, changed"). Next to the line, the list **Which steps** keeps **All steps**, **Moves only** (only the Move body steps) or **Other changes only** (everything that makes, changes or removes the bodies, with the sketches those steps need). The words go away with the filter; nothing in the part changes, and it is not an undo step.

- **made**: the step made a body that was not there before, such as the first extrude of a body or a copy.
- **changed**: the step changed a body that was already there: a cut, a hole, a fillet, a scale, a join into it.
- **moved**: the step only placed a body, with Move body (a Scale is a change, not a move).
- **removed**: the body was there and is gone after the step, because a Combine used it up or Remove body deleted it.

Edge cases:

- A copy made by a pattern is made by the pattern step, and the steps of the body it came from are listed too.
- A Combine marks its target changed and each body it used up removed; picking a body that was used up lists the Combine as the step that removed it.
- A Scale is a change, so it stays under Other changes only.

## Parts with hundreds of features

A part with hundreds of features is tested at 750. PartCraft keeps the solid it had part-way through the history, so a change late in the history rebuilds only the features after it; a change near the top rebuilds everything built on it, which takes longest. Undo and redo rebuild only from where the two states differ. To work faster on a big part, roll back to where you are working (see Roll back above) or suppress what you do not need for now. Several cuts and bosses that do not touch each other are applied together, so a part made of many separate holes and bosses builds quicker than the number of features suggests.

A big part rebuilds in the background: the build chip at the bottom says **Rebuilding…** with how far it has got, and the view, the panels and the menus keep working while it runs. The part on screen is the last one built until the new one is ready. If you change something again while it rebuilds, PartCraft builds the newest version and drops the one in progress. A small part still rebuilds at once.

## Undo and redo

- {{key:Mod+Z}} or {{ui:Undo}} undoes the last change: a feature, a setting, a sketch edit, a drag. The status bar says what, for example "Undid change dimension."
- {{key:Mod+Y}}, {{key:Mod+Shift+Z}} or {{ui:Redo}} redoes it.
- PartCraft keeps the last 200 steps (a part so big that 200 copies would use a lot of memory keeps fewer, never fewer than the newest 20). Changes on the drawing sheet (a section, a moved GD&T symbol) are in the same list. Opening a file or starting a new part clears it.

:::mac
On a Mac, use ⇧⌘Z to redo. In Safari, ⌘Y may open the browser's history instead.
:::

To keep a named version of the part, with a picture, and bring it back in one step, see [Restore points](topic:restore-points).
