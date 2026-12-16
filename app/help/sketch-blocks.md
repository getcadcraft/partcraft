---
title: Sketch blocks
summary: Keep a piece of sketch geometry once under a name, place it many times, and change every copy by editing the block.
section: tasks
order: 17
keywords: spline in a block, text in a block, dimension a copy, block, sketch block, symbol, reuse, repeat, instance, copy, make block, insert block, edit block, explode, rigid group, cluster, save block, load block
---

A block is a piece of sketch geometry (lines, arcs, circles, points, splines and text) that you draw once, name, and place as many times as you need. Change the block and every copy, in every sketch of the part, changes with it.

Splines and text in a block, and dimensions on a single part of a copy, are in the lab build, for 0.15.

## Make a block

1. Draw the outline, for example a slot made of two lines and two arcs.
2. Select it. The Blocks card appears at the right of the sketch.
3. Type a name, choose the base point (the first point, the middle of the box or the sketch origin) and choose {{ui:Make block from selection}}.

The selection becomes one piece. Dragging it moves the whole piece. Relations and dimensions wholly inside the selection go into the block. A relation to geometry outside the selection cannot go with it: it is dropped and the status line says how many.

A block used once is a rigid group of its own: there is no second grouping feature. Make a block from the selection and leave it at one copy.

## Place copies

Choose a block in the list (the number after its name is how many copies the part holds), set the **Angle** and **Scale**, then click in the sketch. The tool stays on, so you can place several in a row. Press Esc to stop.

Each copy has a base point. Put a dimension or a relation on that point (for example a horizontal distance from the origin) and the whole copy moves to the typed value. The angle and the scale of a copy are typed values: they are not solved by relations. Set them before you place the copy; for another angle or scale, delete the copy and place it again (dimensions on the old copy go with it).

Splines and text in a block are placed, turned and scaled with each copy: a copy at scale 2 has letters twice as tall. The letters of a copy take part in profiles like any sketch text.

Copies take part in profiles: an Extrude of a sketch with three slot copies makes three slots.

## Dimension a copy

In the Select or Dimension tool, one line, arc, circle, spline or point of a copy can be picked like the sketch's own geometry. For example choose Dimension, click an edge line of a copy, click the sketch origin, place the label and type the distance: the whole copy moves to suit. Relations work the same way, for example Coincident between a point of a copy and a point of the sketch.

A copy only moves: its size and turn come from **Scale** and **Angle**. So a length or radius inside one copy cannot be driven from the sketch (the Dimension tool makes it a reference dimension, shown in brackets), and a relation that would need the copy to turn is shown as over defined.

Dragging a line or point of a copy drags the whole copy. Delete with a part of a copy selected deletes that copy.

## Edit a block

Choose {{ui:Edit}} on a block. The sketch shows the block alone, and the rest of the sketch is set aside. Change it as any sketch, then choose {{ui:Finish}}: every copy in every sketch is refreshed and the features after them rebuild. Finish is one undo step. {{ui:Cancel}} leaves the block as it was. Edits made while the block is open are not undone one by one.

Corners and edges keep their names through an edit while they still exist in the block. A dimension or relation that used a corner or edge you removed is dropped: the Blocks card and the status line name each one with its sketch. Undo brings the block and the dimensions back.

## Explode, rename, delete

- {{ui:Explode}} turns one copy into plain lines, arcs, splines and text at its place; dimensions on the copy's parts stay on the plain geometry. The count of copies drops. Relations that were inside the block come along; those that depend on its turn are left out when the copy was turned.
- {{ui:Rename}} changes the name everywhere.
- {{ui:Delete}} works only when the block has no copies.

## Save and load a block

{{ui:Save block…}} writes one block to a small file ending in `.pcblock.json`. {{ui:Load block…}} adds the blocks of such a file to the part. It is a settings-like file, not a model format.

## Limits

- A block holds lines, arcs, circles, points, splines and text. Ellipses, conic curves and patterns are not in a block yet.
- Copying a whole sketch and pasting it leaves out its block copies and the dimensions on them.
- A text in a copy cannot be picked on its own: clicking it takes the whole copy.
- No blocks inside blocks, no blocks shared live between files, no blocks in 3D sketches.
- A block file does not carry a font file of your own that its text was set in: the loaded letters keep their shape.
- A part whose blocks hold splines or text, or that dimensions a part of a copy, cannot be opened by an older PartCraft. A PartCraft that does not have blocks opens other parts without the copies' geometry. Keep a copy of the file if you share it with an older version.
- Blocks of several hundred lines have not been timed for solver speed.

See also [Draw your first sketch](topic:sketch-basics) and [Sketch tools](topic:sketch-tools).
