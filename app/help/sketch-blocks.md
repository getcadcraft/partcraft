---
title: Sketch blocks
summary: Keep a piece of sketch geometry once under a name, place it many times, and change every copy by editing the block.
section: tasks
order: 17
keywords: block, sketch block, symbol, reuse, repeat, instance, copy, make block, insert block, edit block, explode, rigid group, cluster, save block, load block
---

A block is a piece of sketch geometry (lines, arcs, circles and points) that you draw once, name, and place as many times as you need. Change the block and every copy, in every sketch of the part, changes with it.

## Make a block

1. Draw the outline, for example a slot made of two lines and two arcs.
2. Select it. The Blocks card appears at the right of the sketch.
3. Type a name, choose the base point (the first point, the middle of the box or the sketch origin) and choose {{ui:Make block from selection}}.

The selection becomes one piece. Dragging it moves the whole piece. Relations and dimensions wholly inside the selection go into the block. A relation to geometry outside the selection cannot go with it: it is dropped and the status line says how many.

A block used once is a rigid group of its own: there is no second grouping feature. Make a block from the selection and leave it at one copy.

## Place copies

Choose a block in the list (the number after its name is how many copies the part holds), set the **Angle** and **Scale**, then click in the sketch. The tool stays on, so you can place several in a row. Press Esc to stop.

Each copy has a base point. Put a dimension or a relation on that point (for example a horizontal distance from the origin) and the whole copy moves to the typed value. The angle and the scale of a copy are typed values: they are not solved by relations.

Copies take part in profiles: an Extrude of a sketch with three slot copies makes three slots.

## Edit a block

Choose {{ui:Edit}} on a block. The sketch shows the block alone, and the rest of the sketch is set aside. Change it as any sketch, then choose {{ui:Finish}}: every copy in every sketch is refreshed and the features after them rebuild. Finish is one undo step. {{ui:Cancel}} leaves the block as it was. Edits made while the block is open are not undone one by one.

Corners and edges keep their names through an edit while they still exist in the block. A dimension that used a corner or edge you removed is dropped.

## Explode, rename, delete

- {{ui:Explode}} turns one copy into plain lines and arcs at its place. The count of copies drops. Relations that were inside the block come along; those that depend on its turn are left out when the copy was turned.
- {{ui:Rename}} changes the name everywhere.
- {{ui:Delete}} works only when the block has no copies.

## Save and load a block

{{ui:Save block…}} writes one block to a small file ending in `.pcblock.json`. {{ui:Load block…}} adds the blocks of such a file to the part. It is a settings-like file, not a model format.

## Limits

- A block holds lines, arcs, circles and points. Splines, ellipses, text and patterns are not in a block yet.
- No blocks inside blocks, no blocks shared live between files, no blocks in 3D sketches.
- Dimensions and relations to a single edge or corner inside a copy are not built yet: dimension the base point.
- A PartCraft that does not have blocks opens the part without the copies' geometry. Keep a copy of the file if you share it with an older version.
- Blocks of several hundred lines have not been timed for solver speed.

See also [Draw your first sketch](topic:sketch-basics) and [Sketch tools](topic:sketch-tools).
