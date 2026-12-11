---
title: Restore points: named versions of a part
summary: Name the part as it is before a risky change, carry on, and bring that version back later from a list with pictures, without saving copies of the file.
section: tasks
order: 93
keywords: restore point, version, versions, named version, snapshot, revert, go back, look at an earlier version, every save, version history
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

## Revert to the saved file

{{ui:File}} › {{ui:Revert}} goes back to the part as it was when the file was last saved or opened. It asks first. The changes since then are put aside in one undo step, so {{ui:Undo}} brings them back. A new part that was never saved has nothing to go back to.

## Good to know

- Restore points are for a part. In an assembly, open the part first.
- A point holds the part as the file would have it, without the other points, so points do not nest.
- An older file with no points opens as before; an older PartCraft opens a part with points and ignores them.
- Parts with large imported meshes close to the size limit, and assemblies with linked files, have not been tried.
- An assistant you connect can list, add (with a name) and restore points. Each is one undo step.

See also [Save and reopen a part](topic:save-reopen), [Roll back and forward through the history](topic:rollback) and [Change a part through its history](topic:edit-history).
