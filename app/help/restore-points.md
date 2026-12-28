---
title: Restore points: named versions of a part
summary: Name the part as it is before a risky change, carry on, and bring that version back later from a list with pictures, without saving copies of the file.
section: tasks
order: 93
keywords: steps of the assistant, assistant history, what the assistant did, undo an assistant change, restore point, delete several restore points, version, versions, named version, snapshot, revert, go back, look at an earlier version, every save, version history, open without restore points, remove all points, smaller file
---

A restore point is a named version of the whole part, kept inside the part's own file with a small picture and the time. You can add one before a risky change, carry on, and a day later bring that state back, without keeping five copies of the file.

## Add a restore point

1. Open {{ui:File}} › {{ui:Restore points}}.
2. Choose **Add a restore point...**, type a name such as "before the new hinge", and press Enter.

The point appears at the top of the list with a picture of the view, its name, the date and time with the time zone, and its size. Adding a point is not an undo step. **Save the file to keep it**: the points live in the file.

A part keeps at most 20 points, and all of them together stay under about 3 MB. When a new point would not fit, the app says so and nothing is dropped without asking: delete one you no longer need.

In the lab, 0.16: a part with large meshes that would not fit as a whole copy can still keep points. The point is kept as the part with its meshes named, not copied: a mesh the part still has is written once, and one you later delete is kept in the file for the points that need it, so the file does not get smaller by deleting it until those points are gone. Each point's row shows the room the point itself takes.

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
- Assemblies with linked files have not been tried.
- An assistant you connect can list, add (with a name) and restore points. Each is one undo step.

## Steps of the assistant

In the lab, 0.16. When an assistant you connected changes a part, an assembly or a drawing, {{ui:File}} › {{ui:Restore points}} lists each change under the heading **Steps of the assistant**, newest first: the time, the assistant's name and what it did. Each row has the state from before that step.

| Button | What it does |
|---|---|
| **Look** | Shows the part, the assembly or the sheet as it was before that step, with a banner. Nothing changes. **Leave** returns |
| **Go back to before this step** | Asks, then puts it back as it was before that step, as one undo step named "Back to before: <what it did>". {{ui:Undo}} returns to where you were |
| **Clear the list** | Empties the list of the open file. The button shows the room the list takes |

- **What is listed:** calls that made an undo step, such as setting a parameter, adding a feature, adding a view or a dimension, or inserting and moving parts in an assembly (one row for each call). A script run is one row. Adding a restore point is not listed (it does not change the shape), nor are calls that only read, previews, a script you run yourself, or your own edits and your own going back.
- **Your later changes:** going back also takes away everything after that step, the changes you made by hand included. The question says how many times the file was changed by hand since. {{ui:Undo}} brings them back.
- **After {{ui:Undo}}:** undoing a step does not take its row off the list.
- **Kept with the file:** save the part or assembly and the list is saved in it. Open it again and the rows are there under **From an earlier session**. Each open tab keeps its own list. Anyone you give the file to gets the list too, with the states in it: press **Clear the list** before you save if you do not want that. An older PartCraft opens the file without the list and does not write it back. A part inserted into an assembly from a tab or file brings its own list along.
- **How much is kept:** up to 400 steps and 12 MB for each file. Change the size in **Keep assistant steps up to ... MB** (1 to 200; the setting is this browser's and applies to every file). The oldest steps are dropped first and the list says how many.
- **Drawings:** a drawing tool used while the sheet is closed is listed like any other step, and **Look** then shows the part, not the sheet. With the sheet open, **Look** shows the sheet as it was, read only. Restore points themselves stay for parts.
- **Assemblies and edited parts:** in an assembly the list is the assembly's. A step made while you edit a part from an assembly is listed on that part, with the assembly's name beside it.
- **Look builds in the background:** a progress line with **Cancel** shows while the old state is built, and the window stays usable. Look draws with the built-in kernel; with Exact Solids on, the banner says it shows the default solid.
- An assistant can read the list (`assistant_steps_list`) and go back to before a step (`assistant_step_back`, one undo step). A step the assistant takes back this way is listed like any other of its changes.

**Measured** on one workstation in Chrome (your computer will differ; these are measurements, not promises):

| File | Room a step takes | Look | Go back |
|---|---|---|---|
| A part of 1,000 features | 39 KB for the newest, about 3 KB for each older one | 21 s | 0.5 s |
| A part with an opened mesh of 1,500,000 triangles | about 1 KB (the mesh stays in the part) | 25 s | 9 s |
| An assembly of 200 placed parts | 2 KB for the newest, under 1 KB older | 0.1 s | 0.05 s |

Noting a step added less than 40 ms of work on the page in each of these. Those are the largest sizes tried. A mesh you delete after a step is then kept in the list's own room; a very large one does not fit in 12 MB, and the steps that need it are dropped.

See also [Save and reopen a part](topic:save-reopen), [Roll back and forward through the history](topic:rollback) and [Change a part through its history](topic:edit-history).

In the lab, 0.16: what was asked and answered can be kept with the part too; see [Conversation kept with the part](topic:conversation-with-the-part). Going back to an earlier state leaves that record as it is.

## Compare a restore point

Press {{ui:Compare with now}} on a restore point to see what differs from the part as it is. To compare two points, tick both and press {{ui:Compare these two}}. Comparing changes nothing.

- The history steps are grouped as changed, added, removed, moved and same, with the counts at the top. A changed step lists each value then and now, down to sketch dimensions, moved points and relations (the first twenty relations are listed).
- Named values and equations, materials and colors, and configurations have their own groups.
- Type in the search box to narrow the list. Click a step's name to select it in the history.
- The two shapes are painted on the model in the colors of [Compare with a file](topic:compare-with-a-file), with volume, mass, size and the other numbers under the list. Mass is shown when the part has a material.
- {{ui:Save the differences as CSV}} writes the report as a table. {{ui:Page for print}} opens the printer for the same report.

The window's view, the files attached to the part, the export records and the restore points themselves are not design, so they are not compared.

To compare two separate files, use `partcraft diff` on the command line: see [Compare two part files](topic:scripts-and-cli#compare-two-part-files).

## Bring back one value

When a point is compared with the part as it is, {{ui:Bring back}} beside a value sets that one value to what it was and rebuilds the part. Everything else stays, and one Undo returns it.

- {{ui:Bring back this step's values}} on a changed step brings back all of its values, its sketch included.
- {{ui:Put this step back}} on a removed step puts it at its old place. It is refused, naming what is missing, when a step or an edge it stands on is gone. Put the earlier step back first.
- A value that an equation sets is not overwritten: bring back the equation or the named value instead.
- If a step would then fail to build, nothing is changed and the reason is shown. A sketch relation or a sketch item that was added or removed has no button of its own: use {{ui:Bring back this step's values}}.

