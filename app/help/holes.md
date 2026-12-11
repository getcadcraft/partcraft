---
title: Drill holes and counterbores at sketch points
summary: Put points in a sketch on a face, make simple, counterbored, countersunk, tapped, nut pocket or insert holes at every point, size them by their metric screw, and fix holes that drill the wrong way.
section: tasks
order: 60
keywords: far side, underside, counterbore both sides, back face, screw size, fit, clearance hole, M3, M4, nut pocket, nut trap, heat-set insert, threaded insert, screw into plastic, self-tapping, back to table, hole, hole wizard, drill, modelled thread, 3D printing, counterbore, cbore, countersink, csink, tapped hole, thread, tap drill, metric thread, M6, through all, blind hole, bolt hole, points, hole centers, modeled thread
---

{{ui:Hole}} drills one hole at each loose point of a sketch. A loose point is one made with the Point tool, not the end of a line or the center of a circle.

## Drill holes in a face

1. Click the flat face to drill into, then choose {{ui:Sketch on this face}}.
2. Press {{key:P}} and click where each hole goes. Dimension the points from the edges or the origin if their position matters (see [Fully define a sketch](topic:relations-dimensions)).
3. Choose {{ui:Exit}}.
4. Choose {{ui:Hole}}.

Holes go through the part, 6 mm across. The right panel shows **Holes**: how many were made, "one per sketch point".

**One hole, fast:** click the flat face where the hole goes and choose {{ui:Hole here}} in the right panel. PartCraft adds a sketch on the face with one point where you clicked and a Hole through the part, in one step. Type a number straight away and press {{key:Enter}} for its diameter. To place it exactly, open the new sketch and dimension the point.

**Which sketch is used:** the sketch you just closed or the selected one; otherwise the most recent unused sketch that has loose points. If there is none: "Make a sketch with points where the holes go first (Sketch on a face, then Point)."

## Settings

| Setting | Choices | Default |
|---|---|---|
| **Type** | Simple, Counterbore, Countersink, Tapped, Nut pocket, Heat-set insert, Screw into plastic | Simple |
| **Screw size** | None, a metric size (M2 to M24) or an inch size (#0 to 1 inch): the sizes are filled in (see below). Not shown for Tapped | None |
| **Fit** | Close, Normal, Loose; shown when a screw size is picked, for Simple, Counterbore, Countersink and Nut pocket | Normal |
| **Diameter (mm)** | The hole's diameter | 6 |
| **Through all** | Ticked: right through the part. Clear it for a blind hole | Ticked |
| **Depth (mm)** | Shown when Through all is clear | 10 |
| **Counterbore ⌀** | Shown for Counterbore: the wider recess's diameter | 11 |
| **Counterbore depth** | Shown for Counterbore | 6 |
| **Far side** | None, Counterbore, Countersink: cut where a through hole comes out (see below). Not shown for a blind or Tapped hole | None |
| **Reverse direction** | Drills to the other side of the sketch plane | Off |

Holes drill into the material, square to the sketch plane. A blind hole's depth is measured from the sketch plane; its bottom is flat.

## Follow the part's Print clearance

Tick **Follow the part's Print clearance** on a Hole (plain, counterbore, countersink, a screw's clearance hole, nut pocket) and every diameter is built larger by twice the part's Print clearance, so a printed hole fits the pin it was drawn for. A 6 mm hole with a 0.20 gap is made 6.40 mm. Depths do not change. The panel shows the size drawn and the size made; a diameter you type is the drawn size, and an equation on it keeps working (the gap is added after). Drawings, callouts and the hole table show the drawn size, with a note of the clearance under the hole table.

A new hole starts ticked only when the part has a Print clearance (set it in **Check for 3D printing**); holes made before are not ticked. A tapped hole does not have the tick: its thread follows the part by itself. A part with a following hole is saved so that an older PartCraft refuses it with words rather than make the hole smaller. Slots, sheet metal holes and holes cut from a sketch do not follow. See [Gap ladder](topic:gap-ladder).

## A counterbore or countersink on the far side

**Far side** is in the lab build. It is a field of the Hole: select the Hole feature and find it in the right panel, below **Through all**.

To bolt a 10 mm plate from the top and let the nut in underneath: make a hole with **Diameter (mm)** 6.6 and **Through all**, set **Far side** to **Counterbore**, then type **Far side diameter (mm)** 11 and **Far side depth (mm)** 4. The counterbore is cut into the underside, on the same axis. A **Countersink** takes a diameter and an angle (90° or 82°). The near side's **Type** can stay Simple, or have its own counterbore, countersink or nut pocket: both are then cut.

- **Far side** is offered when the hole goes through: **Through all** is ticked, or the depth is enough to leave the part. A blind hole and a Tapped hole ignore it; the sizes are kept for when the hole goes through again.
- Where the hole comes out through a sloped or curved face, the far side is cut square to the axis, with its depth counted from the point of the rim that lies deepest in the part, so the whole rim is cut.
- A pattern of the hole repeats the cut made at the first hole.
- A drawing's hole callout gives the far side on a second line, such as "far side CBORE Ø11 × 4", and the hole table adds it after the size.
- The mesh kernel builds it; with Exact Solids on, a part with a far side is built by the mesh kernel as a whole.
- The macro export does not write the far side and says so: add it in the other program. A part with a far side saved back to BimCraft goes as a mesh only.
- A part with a far side set does not open in earlier versions of PartCraft. Parts without one are saved as before.

The far diameter must be larger than the hole ("The far side diameter must be larger than the hole."), and some material must be left between the two sides: a 4 mm counterbore on top and a 9 mm one underneath a 10 mm plate is refused.

## Size a hole by its screw

Pick **Screw size**, and the hole takes its sizes from the table for its **Type**. For a counterbored M4 socket head screw:

1. Make the holes as above.
2. Set **Type** to **Counterbore**.
3. Set **Screw size** to **M4** and **Fit** to **Normal**. **Diameter (mm)** reads 4.5, **Counterbore ⌀** 7.5 and **Counterbore depth** 4.4.

You can still type any of these. A size you type is kept when the screw, the fit or the part changes; its label says **typed**, and {{ui:Back to table}} under the fields returns the table's number. An equation on a size counts as typed. **Screw size** set to **None** leaves the numbers as they are and stops filling them. A drawing's hole table and hole callout name the screw, such as "Ø4.5 THRU, for M4, normal fit".

| Screw | M2 | M2.5 | M3 | M4 | M5 | M6 | M8 | M10 | M12 | M16 | M20 | M24 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Close fit ⌀ | 2.2 | 2.7 | 3.2 | 4.3 | 5.3 | 6.4 | 8.4 | 10.5 | 13 | 17 | 21 | 25 |
| Normal fit ⌀ | 2.4 | 2.9 | 3.4 | 4.5 | 5.5 | 6.6 | 9 | 11 | 13.5 | 17.5 | 22 | 26 |
| Loose fit ⌀ | 2.6 | 3.1 | 3.6 | 4.8 | 5.8 | 7 | 10 | 12 | 14.5 | 18.5 | 24 | 28 |
| Socket head ⌀ / height | 3.8/2 | 4.5/2.5 | 5.5/3 | 7/4 | 8.5/5 | 10/6 | 13/8 | 16/10 | 18/12 | 24/16 | 30/20 | 36/24 |
| Flat head ⌀ (90°) | none | none | 6.72 | 8.96 | 11.2 | 13.44 | 17.92 | 22.4 | 26.88 | 33.6 | 40.32 | none |
| Nut across flats / thickness | 4/1.6 | 5/2 | 5.5/2.4 | 7/3.2 | 8/4.7 | 10/5.2 | 13/6.8 | 16/8.4 | 18/10.8 | 24/14.8 | 30/18 | 36/21.5 |

**From public standards:** the clearance holes (ISO 273: fine, medium and coarse series), the socket head cap screw's head (ISO 4762), the flat head screw's head at its sharp corner (ISO 10642) and the hexagon nut (ISO 4032). Check them against the edition your work calls for.

**Our own allowances:** the counterbore is the head plus 0.5 mm across up to M5 and 1 mm above, and the head's height plus 0.4 mm deep.

For M2, M2.5 and M24 there is no flat head table: with **Countersink** the panel says so and changes no size.

## Inch screws

The **Screw size** list goes on after the metric sizes with the Unified inch series, from number 0 to 1 inch: #0, #1, #2, #3, #4, #5, #6, #8, #10, #12, 1/4, 5/16, 3/8, 7/16, 1/2, 9/16, 5/8, 3/4, 7/8 and 1 inch. It works as the metric list does: the **Fit** (close, normal or loose) fills the clearance diameter, **Counterbore** fills the diameter and depth for a socket head cap screw, and **Countersink** fills the 82° countersink for a flat head screw. Any of them can still be typed over. All the figures are in millimeters, as every size in a hole is. The drawing's hole callout names the inch screw.

| Screw | #0 | #1 | #2 | #3 | #4 | #5 | #6 | #8 | #10 | #12 | 1/4 | 5/16 | 3/8 | 7/16 | 1/2 | 9/16 | 5/8 | 3/4 | 7/8 | 1 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Close fit ⌀ | 1.68 | 2.01 | 2.34 | 2.67 | 3 | 3.33 | 3.66 | 4.32 | 4.98 | 5.66 | 6.55 | 8.19 | 9.82 | 11.46 | 13.1 | 14.73 | 16.37 | 19.65 | 22.92 | 26.19 |
| Normal fit ⌀ | 1.83 | 2.16 | 2.49 | 2.82 | 3.15 | 3.48 | 3.81 | 4.47 | 5.13 | 5.83 | 6.75 | 8.43 | 10.12 | 11.81 | 13.49 | 15.18 | 16.87 | 20.24 | 23.61 | 26.99 |
| Loose fit ⌀ | 2.13 | 2.46 | 2.79 | 3.12 | 3.45 | 3.78 | 4.11 | 4.78 | 5.44 | 6.1 | 6.96 | 8.68 | 10.42 | 12.15 | 13.89 | 15.63 | 17.36 | 20.84 | 24.31 | 27.78 |
| Socket head ⌀ / height | 2.44/1.52 | 3/1.85 | 3.56/2.18 | 4.09/2.51 | 4.65/2.84 | 5.21/3.17 | 5.74/3.51 | 6.86/4.17 | 7.92/4.83 | none | 9.52/6.35 | 11.91/7.94 | 14.27/9.52 | 16.66/11.11 | 19.05/12.7 | 21.44/14.29 | 23.83/15.88 | 28.57/19.05 | 33.32/22.22 | 38.1/25.4 |
| Flat head ⌀ (82°) | 3.05 | 3.71 | 4.37 | 5.03 | 5.69 | 6.35 | 7.01 | 8.33 | 9.65 | 10.97 | 12.7 | 15.88 | 19.05 | 20.62 | 22.22 | 25.4 | 28.57 | 34.92 | 41.27 | 47.63 |
| Insert hole ⌀ × depth | 2.52 × 3.29 | 2.85 × 3.78 | 3.18 × 4.28 | 3.51 × 4.77 | 3.84 × 5.27 | 4.78 × 5.76 | 5.11 × 6.26 | 5.77 × 7.25 | 6.43 × 8.24 | 7.49 × 9.23 | 8.35 × 10.53 | 9.94 × 12.91 | none | none | none | none | none | none | none | none |

**Where the figures come from:** the socket head cap screw's head (ASME B18.3; none for #12). **Our own:** the clearance diameters follow one rule, because the published inch tables differ from one another: close = the screw's diameter + the larger of 0.006 inch and 1/32 of the diameter; normal = + the larger of 0.012 inch and 1/16; loose = + the larger of 0.024 inch and 3/32. The flat head's diameter at its sharp corner and the counterbore's extra width and depth are starting values of ours as well. Check them against the standard your work calls for. A nut pocket has no inch table: the panel says so and changes no size.

A part with an inch screw says file version 39: an older PartCraft refuses the file instead of guessing at the size.

## A taper on a hole

A simple hole has a **Taper angle**. Positive narrows the hole with depth, as a taper pin's seat or the draft of a moulded hole; negative widens it. **Diameter** is the diameter at the face you sketched on, and the hole's wall is one cone. Both kernels build it. A taper that would close the hole before it reaches its depth is refused, with the depth at which it would reach zero. The field shows on **Simple** holes only; a counterbore, countersink or tapped hole keeps a straight bore. A part with a taper says file version 39. Not built: a tapered pipe thread, and a taper on a hole in a curved face is untested on the exact kernel.

## Nut pocket

A hole with a six-sided recess at the face you sketched on, that holds a hexagon nut. **Pocket across flats** is the nut's width plus the **Gap round the nut** on both sides, and **Pocket depth** is the nut's thickness plus the gap. The gap starts at 0.2 mm. **Turn of the hexagon** rotates the pocket; at 0 a corner points along the sketch's horizontal axis. M3 gives a pocket 5.9 across and 2.6 deep round a 3.4 mm hole. The mesh kernel builds it; with Exact Solids on, a part with a nut pocket is built by the mesh kernel as a whole.

## Heat-set insert and screw into plastic

These two are **starting values of ours, not a standard**, for M2 to M8. The panel marks them.

| Screw | M2 | M2.5 | M3 | M4 | M5 | M6 | M8 |
|---|---|---|---|---|---|---|---|
| Insert hole ⌀ | 3 | 3.5 | 4 | 5.6 | 6.6 | 8 | 10 |
| Insert hole depth | 4 | 4.75 | 5.5 | 7 | 8.5 | 10 | 13 |
| Screw into plastic ⌀ | 1.7 | 2.125 | 2.55 | 3.4 | 4.25 | 5.1 | 6.8 |

The inch sizes #0 to 5/16 have insert holes by the same rule on their diameter. For an insert of your own size, leave **Screw size** empty and type the hole's **Diameter** and **Depth**.

**The wall and the floor are checked.** For a heat-set insert hole PartCraft measures the body as it is when the hole is cut: the wall round the hole at its thinnest place and the material left under it. When either is thinner than the insert needs, the hole says so and by how much, for example "the wall round it is 0.51 mm at the thinnest place and an insert of this size needs 2 mm: 1.49 mm short". The wall must be at least half the hole's diameter (never under 1.2 mm) and the material under the hole at least 0.3 of its diameter (never under 1.2 mm): starting values of ours, so check the maker's sheet. The check is the mesh kernel's; with Exact Solids on, the hole is built without the message.

Inserts differ from maker to maker: check the maker's sheet for your insert. How tight a screw cuts into plastic depends on the printer and the material: print a test piece. Choosing **Heat-set insert** turns **Through all** off.

The counterbore must be wider than the hole ("The counterbore must be wider than the hole.") and, for a blind hole, shallower than it ("The counterbore must be shallower than the hole.").

## A bolt circle

For holes evenly spaced round a center, make **one** hole and pattern it: select the Hole feature, then choose {{ui:Circular}} (see [Pattern and mirror features](topic:patterns-mirror)). The pattern follows when you change the hole's size.

## When holes go the wrong way

- "There is nothing to drill on that side of the sketch. Try reversing the direction." The sketch sits on the far side of the material. Tick **Reverse direction**.
- "Put sketch points where the holes go (Point tool), then make the hole." The sketch has no loose points. Line ends and circle centers do not count.
- "There is nothing to drill yet." A hole needs a solid. Make a boss first.

## Holes in assemblies

Each hole has an axis. In an assembly, **Center on** can put a joint on a hole's axis, listed as "Hole1, hole 2", so a pin or bolt part lines up with it. See [Build an assembly](topic:build-assembly).

## Countersunk holes

Set **Type** to **Countersink** and pick a **Screw size**, or type **Countersink ⌀** (at the surface) and **Countersink angle**: 90° (ISO metric flat-head screws) or 82° (inch screws). The table's diameter is the head at its sharp corner; to sink the head a little below the surface, type a larger one. The cone's face is named "countersink" in the panels.

## Tapped holes

Set **Type** to **Tapped**. **Thread family** starts at ISO metric: choose the **Thread**, M2 to M24 coarse. The hole is drilled at the tap drill size from the table below (nominal diameter minus pitch, to the drill series, as ISO 2306 lists for a 6H thread); the **Diameter (mm)** box is not used. For a blind hole, **Thread depth (mm)** sets how deep the thread goes.

| Thread | M2 | M2.5 | M3 | M4 | M5 | M6 | M8 | M10 | M12 | M14 | M16 | M18 | M20 | M22 | M24 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Pitch | 0.4 | 0.45 | 0.5 | 0.7 | 0.8 | 1 | 1.25 | 1.5 | 1.75 | 2 | 2 | 2.5 | 2.5 | 2.5 | 3 |
| Tap drill ⌀ | 1.6 | 2.05 | 2.5 | 3.3 | 4.2 | 5 | 6.8 | 8.5 | 10.2 | 12 | 14 | 15.5 | 17.5 | 19.5 | 21 |

In the lab build, **Thread family** also offers Unified coarse (UNC), Unified fine (UNF), Whitworth (BSW) and Acme, with their inch sizes (see [Threads](topic:threads)). The hole for an inch thread is bored at the major diameter less one pitch, such as ⌀5.08 mm for 1/4-20 UNC. That is a working rule, not a drill size from a table. The **Screw size** list of the other hole types has the metric and the inch sizes.

The thread is **cosmetic** at first: the model has the drilled hole, the view draws the thread's major diameter as dashed circles, and the drawing sheet carries the callout as a note, such as "4× M8×1.25 - 6H, thread through". STEP exports the drilled hole only.

Tick **Modeled** to cut the real helical thread into the hole, for 3D printing. **Clearance (mm)** makes it that much larger all round, so a printed bolt fits: 0.1 to 0.2 mm suits most printers. See [Threads on shafts and bores, drawn or modeled](topic:threads), which also puts threads on shafts.

:::note
Counterdrilled and slotted holes, pipe and tapered threads, tapered holes with a thread, and metric fine-thread tables are not built yet.
:::
