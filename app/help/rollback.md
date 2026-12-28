---
title: Roll back and forward through the history
summary: Step the rollback bar up and down one feature at a time to watch the part being built, insert features in the middle, and return to the end.
section: tasks
order: 92
keywords: rollback, roll back, roll forward, rollback bar, step through history, insert feature, freeze, history
---

The rollback bar decides how much of the history is built. Features below it are grayed and not built; new features go in at the bar.

## Step one feature at a time

With the part on screen (no sketch or drawing open):

| Do | Result |
|---|---|
| {{key:[}} or the up arrow button next to the part name | The bar moves up one feature |
| {{key:]}} or the down arrow button | The bar moves down one feature |
| {{key:End}} or the bar-to-the-end button | Every feature is built again |

While a [section view](topic:section-view#move-the-cut-with-keys-or-the-wheel) is on, {{key:[}} and {{key:]}} move the cut instead of the bar.

The status bar says where the bar is, for example "Rollback bar after Sketch1: 1 of 2 features built". The buttons are off when the bar cannot move further that way.

You can also choose {{ui:Roll back to here}} on any feature, or click **Rollback bar · roll forward** in the history.

To look at an earlier step without moving the bar, rest the pointer on it in the history: see [Change a part through its history](topic:edit-history).

## Look back with the slider

Above the history list, the slider **Look back at a step** has one stop for each step (a folder's steps each count). Drag it, or focus it and press the arrow keys, and the part is drawn as that step left it, green and see-through over the model. The status bar says which: "Looking at step 4 of 9: Fillet1". The rollback bar does not move, nothing is committed and the undo list gets no new entry. The last stop is the part as built. Press {{key:Esc}}, click elsewhere, or move the slider to its end to come back.

A step that takes too long to build, or needs an exact kernel that is off, cannot be drawn; the status bar says so.

## Save or export a past step

With the slider on a step, or from the right-click menu of a step in the history:

- **Save this step as a new part** downloads a part file with the steps up to and including that one, the sketches they use, the variables and equations they still need, the material and the units. The rollback bar is clear and the name is the part name, "at", and the step name, for example "Bracket at Fillet1". Tick **Open it now** to open it after the download (PartCraft asks first when the current part has unsaved changes). Studies, the drawing sheet and variants are not carried over.
- **Export this step** writes the shape of that step as STL, 3MF or STEP. The file name carries the step name. STEP is exact when the exact kernel is on, otherwise faceted.

The part you are working on is not changed and is not marked as changed. A step that did not build cannot be saved or exported, and an assembly gets "Not for assemblies yet". The command line tool does the same: `partcraft save-step part.json --step Fillet1 --out new.json` (the step by name or by number).

## Insert a feature in the middle

1. Step the bar back until it sits where the new feature belongs.
2. Add the feature: it goes in at the bar.
3. Press {{key:End}} to build the rest of the history on top of it.

Every move of the bar is a step you can undo with {{key:Mod+Z}}. The bar's place is saved in the file, so a part can be sent rolled back. The command line tool moves it too: `partcraft rollback part.json` and `partcraft forward part.json --end`.

To keep a named version of the whole part and bring it back later, see [Restore points](topic:restore-points).
