---
title: Build on a part from another file, and keep it up to date
summary: A step-by-step walk (in the lab): link a block's body into a new part, build a ring around its hole, then change the hole in the first file and bring the ring up to date with one Update.
section: tasks
order: 73
keywords: linked bodies, link from a part file, reference part, external reference, mating part, design around, update from file, check links, relink, break link, walkthrough, tutorial, project edge, follow, ring, gasket, spacer
---

This is in the lab build, not in a released PartCraft yet.

## What you will do

You have a block with a hole, saved as its own file. You make a ring that fits around the hole, as a separate part. Then the hole changes, and the ring follows without being drawn again. It takes about ten minutes.

For every button and rule in one place, see [Link bodies from another part file](topic:bodies#link-bodies-from-another-part-file).

## 1. Make and save the block

Start a new part. On the Top plane, sketch a 60 × 40 mm rectangle and a 10 mm circle in its middle, then extrude 20 mm. Save it as *block.partcraft.json*. [Draw your first sketch](topic:sketch-basics) shows the drawing tools.

![The block with its 10 mm hole, saved as its own file.](linked-bodies-1.webp)

## 2. Link it into a new part

Start another new part. Click empty space so that nothing is selected, and in the part panel choose {{ui:Link from a part file…}} under **Body**. Pick *block.partcraft.json*. The card lists the bodies in the file, each ticked. Choose {{ui:Link}}.

![The card lists the file's bodies. Link brings in the ticked ones.](linked-bodies-2.webp)

## 3. Look at what arrived

The history shows one step, *Linked: block*. The block is a [reference body](topic:bodies#reference-bodies): you see through it, and it is left out of exports, mass and the parts list. With nothing selected, the **Links** list names the file and says it is up to date.

![The linked block, and the Links list with the file it came from.](linked-bodies-3.webp)

## Put it where you want it

A linked part need not stay where the other file has it. With nothing selected, choose {{ui:Edit place}} in the **Links** list, type 40 under **Move X** and 90 under **Turn Z**, watch the small view and choose {{ui:Apply}}. One {{ui:Undo}} puts it back. To stand it on a face of your part instead, pick a point and a plane: see [Place a linked part](topic:bodies#place-a-linked-part). Choose {{ui:Reset}} before going on with the steps below.

## 4. Build the ring

1. Click the top face of the block and start a {{ui:Sketch}}.
2. Choose {{ui:Project edge}} and click the edge of the hole. Keep **Follow** ticked, so the circle stays tied to the block.
3. Draw a second circle from the same center, larger than the first (about 28 mm across).
4. Exit the sketch and {{ui:Extrude}} it 5 mm.

The ring is a body of this part. The linked block stays separate from it, although they touch.

![A ring sketched on the linked block, around the projected edge of its hole.](linked-bodies-4.webp)

## 5. Change the hole, then update the ring

Save the ring's part. Open *block.partcraft.json*, change the hole from 10 mm to 16 mm and save it. Go back to the ring's part, click empty space and choose {{ui:Check links}}: the file now shows **changed**. Choose {{ui:Update}}. The status line says one body was replaced, and the inside of the ring is now 16 mm.

![After Update the hole is 16 mm and the ring's inside has followed it.](linked-bodies-5.webp)

One {{ui:Undo}} brings back the old block and the old ring.

## When the file moves or you are finished with it

- The part keeps its own copy of the block, so it opens even when *block.partcraft.json* is not there. The list then says **not found** or **no access yet**.
- {{ui:Relink…}} takes the bodies from another file, such as a newer copy under a different name.
- {{ui:Break link}} keeps the bodies as they are and stops following the file.
- Besides whole bodies you can link single faces, edges and curves as one reference body: see [Pick single faces, edges and curves](topic:bodies#pick-single-faces-edges-and-curves). Nothing updates until you choose {{ui:Update}}.
