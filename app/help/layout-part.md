---
title: One layout, several parts
summary: Draw the sizes and positions once in a part of sketches, reference planes, axes and points, link it into the parts that use them, and bring each up to date with one Update (in the lab).
section: tasks
order: 74
keywords: layout sketch, skeleton, top-down design, master sketch, linked sketch, linked plane, link from a part file, design around, update from file, break link, project edge, follow, linked axis, linked point, reference axis, sketch blocks, font file
---

This is in the lab build, not in a released PartCraft yet.

A **layout** is an ordinary part that holds only sketches and reference geometry (planes, axes and points): the outline of a product, where its posts stand, how high a shelf sits, the line a lid turns about. Link it into each part that has to agree with it. When the layout changes, each of those parts takes the change with its own {{ui:Update}}.

## Try it

### 1. Make and save the layout

Start a new part. On the Top plane, sketch a 120 × 80 mm rectangle around the origin, dimension both sides, and draw a 30 mm circle at its middle. Name the sketch *Outline*. Add a reference plane 40 mm above the Top plane and name it *Shelf*. On it, sketch a 12 mm circle 25 mm from the middle and name that sketch *Post*. Save it as *layout.partcraft.json*. It has no solid, and it does not need one.

![The layout: a rectangle and a circle on the Top plane, and a small circle on the plane Shelf above it. No solid.](layout-part-1.webp)

### 2. Link it into a part

Start a second part. Click empty space and choose {{ui:Link from a part file…}} under **Body**. Pick the layout. The card says the file has no bodies and lists **Sketches** and **Planes**, each ticked. Choose {{ui:Link}}. (A file that does have bodies lists its sketches and planes unticked: tick the ones you want.)

![The card lists the sketches and planes of the file, each ticked.](layout-part-2.webp)

### 3. Look at what arrived

The history shows the row *Linked: layout* with the sketches and the plane under it, each with a link mark. They are read-only: a double-click on *Outline* does not open it, and the status line says where it comes from.

![The new part with the row Linked: layout in the history, and the linked sketches and plane in the view.](layout-part-3.webp)

### 4. Build on the linked sketches

{{ui:Extrude}} *Outline* 10 mm. Start a sketch on *Shelf*, use {{ui:Project edge}} on the circle of *Post* with **Follow** ticked, and extrude it down to the plate.

![The plate extruded from Outline, and the post from the projected circle on Shelf.](layout-part-4.webp)

### 5. Change the layout and update

Save this part. Open the layout, change 120 to 150, move the post circle to 40 mm from the middle and save. Back in the part, the **Links** list says **changed**. Choose {{ui:Update}}: the plate is 150 mm long and the post has moved. One {{ui:Undo}} brings both back.

![After Update: the plate is longer and the post has moved. The Links list says up to date.](layout-part-5.webp)

## Place a linked part

In the lab. A layout does not have to arrive where it was drawn. The card of the link has a **Place** section, and the **Links** list has {{ui:Edit place}}: type a move and a turn, or pick a point and a flat face of this part to put the layout on. The sketches, planes, axes and points move together, the curves keep their identity, and what you built on them follows. {{ui:Update}} brings the changed layout to the same place. See [Place a linked part](topic:bodies#place-a-linked-part) for every control.

**Try it.** Link the layout, choose {{ui:Edit place}}, enter 50 under **Move X** and apply: the linked sketches and whatever stands on them move 50 mm.

## What follows and what does not

- **Follows:** the curves, relations and dimensions of the linked sketches, and the place of the linked planes, axes and points. A curve that is still there keeps its identity, so profiles, projections with **Follow** and sketches on the linked planes hold.
- **New** sketches and planes of the layout arrive at the next {{ui:Update}}. A new axis or point is not added by itself: press {{ui:Relink}}, pick the layout and tick it. A sketch, plane, axis or point the layout no longer has is removed, unless a step of this part stands on it: then it stays where it was (a sketch without its curves) and is marked. The status line counts what was replaced, added and gone, and names sketches that lost curves.
- **Nothing updates by itself.** The file is looked at when the part opens, when the window gets focus and on {{ui:Check links}}. Each part is updated on its own.
- The part keeps its own copy, so it opens without the layout file.

## Changing, breaking and deleting a link

A linked sketch, plane, axis or point cannot be opened, changed or deleted on its own, and a double-click says why. The dimensions of a linked sketch are not parameters of this part. You can still hide it, and you can suppress it.

- {{ui:Break link}} (in the **Links** list, or in the panel of a linked step) turns them into ordinary steps of this part. A linked axis becomes an axis of the type **Fixed: typed point and direction**, with its numbers to edit; a linked point becomes a point with typed coordinates.
- {{ui:Delete everything linked}} (the trash button on the *Linked* row) removes them all. If later steps stand on them, it asks first and names those steps, which are deleted too.

## Axes and points

The card also lists the **Axes** and **Points** of the layout. However each was made there (through two points, along an edge, at a center of mass), it arrives as it is built: a fixed axis or point, so it does not depend on the layout's solids. Use a linked axis for a {{ui:Revolve}} or a {{ui:Circular pattern}}, and a linked point for a plane through it, an {{ui:Extrude}} up to it or the end of a 3D sketch line.

## Sketch blocks and font files

A sketch that uses [sketch blocks](topic:sketch-blocks) brings the blocks with it. They are copied into this part, under a new name if the name is taken, and an Update gives the copies their new shape. A block that came this way cannot be edited or renamed here. Text set in a font file that is kept in the layout brings the font file. Text in a font of the computer brings the font's name, and a computer without that font says so as usual.

A part that links an axis, a point, a block or a font file, or that holds a fixed axis, is saved as a newer file version, which older PartCraft builds refuse to open.

## Not yet

- The parameters of the layout are not linked values: a number in this part cannot name a parameter of the layout.
- A {{ui:3D sketch}} and a helix of the layout are not listed.
- A projected edge or curve inside the layout arrives as drawn: it follows the layout at your next {{ui:Update}}, not this part's solid.
