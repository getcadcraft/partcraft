---
title: Restore points: named versions of a part
summary: Name the part as it is before a risky change, carry on, and bring that version back later from a list with pictures, without saving copies of the file.
section: tasks
order: 93
keywords: restore point, delete several restore points, version, versions, named version, snapshot, revert, go back, look at an earlier version, every save, version history, open without restore points, remove all points, smaller file
---

A restore point is a named version of the whole part, kept inside the part's own file with a small picture and the time. You can add one before a risky change, carry on, and a day later bring that state back, without keeping five copies of the file.

## Add a restore point

1. Open {{ui:File}} › {{ui:Restore points}}.
2. Choose **Add a restore point...**, type a name such as "before the new hinge", and press Enter.

The point appears at the top of the list with a picture of the view, its name, the date and time with the time zone, and its size. Adding a point is not an undo step. **Save the file to keep it**: the points live in the file.

A part keeps at most 20 points, and all of them together stay under about 3 MB. When a new point would not fit, the app says so and nothing is dropped without asking: delete one you no longer need.

## Look, Restore, Rename, Delete

| Button | What it does |
|---|---|
| **Look** | Shows that version's solid as a pale ghost, with a banner. Your part and its history are not changed. Choose **Leave** to go back, or **Restore** in the banner to bring it back |
| **Restore** | Puts the part back as that version was, as one undo step named "Restore: <name>". {{ui:Undo}} returns to where you were. All the points stay in the list |
| **Rename** | Gives the point another name |
| **Delete** | Removes the point from the file |

Look draws the solid with the built-in kernel, so a part that needs Exact Solids shows the simpler build. Restore rebuilds with whatever kernel is on.

## A point at every save

Tick **A point at every save** in the list. Each time you save, the file then carries a new automatic point, tagged "at a save". This makes the file grow. When the limit is reached, the oldest automatic points go first; points you named are never dropped without asking, and the list says when the limit stopped a new automatic point. Renaming an automatic point makes it a named one. The option is off by default and is kept in the file.

## Open without them

{{ui:File}} › {{ui:Open without restore points}} opens a PartCraft part as it is now and leaves its restore points out (in the lab, 0.15). In the toolbar layout it is under **Import** in the File group. The status line says how many points were left out and how much room they took, and the Open report keeps the same line.

- The file on your disk is not changed by opening it. The first {{ui:Save}} asks "This file had N restore points. Save without them?": **Save without them**, **Save as a new file** (a second file named with "(copy)", the first one is left alone), or **Cancel**. Where the browser cannot write into a file, every save is a download, and the old file stays where it was.
- "A point at every save" stays as the file had it, so new points begin again from here.
- The points are limited in size (about 3 MB in all), so this makes a file a few megabytes smaller at most. It does not remove an unlimited history: the part's feature history, attached files and other contents all stay.
- It takes a PartCraft part file only. Use {{ui:Open}} for assemblies, STEP files, meshes and other kinds. Parts from a cloud folder or the Documents panel, autosave copies and very large files have not been tried with it.

## Delete several at once

In the {{ui:Restore points}} list (in the lab, 0.16), each row has a tick box.

- Tick a box, then hold {{key:Shift}} and click another: every row between the two is ticked too. {{key:Mod}} with a click on a point's name ticks or unticks that one row.
- **Tick all** above the list ticks every row, or none. It shows a dash while only some are ticked.
- **Delete selected (n)** asks first and says how much room the points take: "Delete 6 restore points? The file becomes about 410 KB smaller." The figure is the sum of the sizes of the ticked rows, so it can differ by a few KB from adding up the rounded figures, and from the saved file.
- By keyboard: {{key:Tab}} to a box, {{key:Space}} ticks it, {{key:Shift+Space}} ticks the range from the box ticked last.

The whole deletion is one undo step: {{ui:Undo}} brings all of them back while the part is open. The file changes only when you save. If you are looking at one of the ticked points, the app leaves **Look** first. The ticks are not saved.

## Remove all

In the {{ui:Restore points}} list, **Remove all points** (in the lab, 0.15) asks first, then empties the list in one undo step. {{ui:Undo}} brings the points back while the part is open. The file changes only when you save.

## Revert to the saved file

{{ui:File}} › {{ui:Revert}} goes back to the part as it was when the file was last saved or opened. It asks first. The changes since then are put aside in one undo step, so {{ui:Undo}} brings them back. A new part that was never saved has nothing to go back to.

## Good to know

- Restore points are for a part. In an assembly, open the part first.
- A point holds the part as the file would have it, without the other points, so points do not nest.
- An older file with no points opens as before; an older PartCraft opens a part with points and ignores them.
- Parts with large imported meshes close to the size limit, and assemblies with linked files, have not been tried.
- An assistant you connect can list, add (with a name) and restore points. Each is one undo step.

See also [Save and reopen a part](topic:save-reopen), [Roll back and forward through the history](topic:rollback) and [Change a part through its history](topic:edit-history).
