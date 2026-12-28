---
title: Drill holes and counterbores at sketch points
summary: Put points in a sketch on a face, make simple, counterbored, countersunk, tapped, nut pocket, insert or rivet nut holes at every point, size them by their metric screw, and fix holes that drill the wrong way.
section: tasks
order: 60
keywords: rivet nut, rivnut, blind rivet nut, grip range, thin wall thread, sheet thread, teardrop hole, flat roof, sideways hole, horizontal hole, support-free, print shape, far side, underside, counterbore both sides, back face, screw size, fit, clearance hole, M3, M4, nut pocket, nut trap, heat-set insert, threaded insert, screw into plastic, self-tapping, back to table, hole, hole wizard, drill, modelled thread, 3D printing, counterbore, cbore, countersink, csink, tapped hole, thread, tap drill, metric thread, M6, through all, blind hole, bolt hole, points, hole centers, modeled thread, four corners, corner holes, inspect holes, hole list, list of holes, hole report, CSV, thread hand, left-hand thread, thin nut, nut slot, side slot
---

{{ui:Hole}} drills one hole at each loose point of a sketch. A loose point is one made with the Point tool, not the end of a line or the center of a circle.

## Drill holes in a face

1. Click the flat face to drill into, then choose {{ui:Sketch on this face}}.
2. Press {{key:P}} and click where each hole goes. Dimension the points from the edges or the origin if their position matters (see [Fully define a sketch](topic:relations-dimensions)).
3. Choose {{ui:Exit}}.
4. Choose {{ui:Hole}}.

Holes go through the part, 6 mm across. The right panel shows **Holes**: how many were made, "one per sketch point".

**One hole, fast:** click the flat face where the hole goes and choose {{ui:Hole here}} in the right panel. PartCraft adds a sketch on the face with one point where you clicked and a Hole through the part, in one step. Type a number straight away and press {{key:Enter}} for its diameter. To place it exactly, open the new sketch and dimension the point.

**Several holes, clicked one after another:** click a flat face, tick {{ui:Keep placing}} under {{ui:Hole here}}, set the type and screw size, then click each spot. Each is its own Hole with its own sizes; change them between clicks and choose {{ui:Done}} to end. It works as in [Several in one go](topic:printed-hardware#several-in-one-go). While the tick is on, {{ui:Hole}} starts the same way, unless you have selected a sketch with points.

**Which sketch is used:** the sketch you just closed or the selected one; otherwise the most recent unused sketch that has loose points. If there is none: "Make a sketch with points where the holes go first (Sketch on a face, then Point)."

## Settings

| Setting | Choices | Default |
|---|---|---|
| **Type** | Simple, Counterbore, Countersink, Tapped, Nut pocket, Heat-set insert, Screw into plastic, Rivet nut | Simple |
| **Clearance from** | Inch screws only: **Inch standard table** or **Our rule** (see [Inch screws](topic:holes#inch-screws)) | Inch standard table for a new hole |
| **Screw size** | None, a metric size (M2 to M52) or an inch size (#0 to 1 inch): the sizes are filled in (see below). Not shown for Tapped. **Rivet nut** offers M3 to M10 only | None |
| **Grip range** | Shown for Rivet nut with a screw size: From the wall, or one of the thread's two ranges (see [Rivet nut](topic:holes#rivet-nut)) | From the wall |
| **Fit** | Close, Normal, Loose; shown when a screw size is picked, for Simple, Counterbore, Countersink and Nut pocket | Normal |
| **Diameter (mm)** | The hole's diameter | 6 |
| **Through all** | Ticked: right through the part. Clear it for a blind hole | Ticked |
| **Depth (mm)** | Shown when Through all is clear | 10 |
| **Counterbore ⌀** | Shown for Counterbore: the wider recess's diameter | 11 |
| **Counterbore depth** | Shown for Counterbore | 6 |
| **Print shape** | Round, Teardrop, Flat roof, Automatic by size: a sideways hole that prints without supports (see below) | Round |
| **Far side** | None, Counterbore, Countersink: cut where a through hole comes out (see below). Not shown for a blind or Tapped hole | None |
| **Start** | From the sketch plane, Offset from the sketch plane, or From a face or plane (see [Where a hole starts](topic:holes#where-a-hole-starts)) | From the sketch plane |
| **Reverse direction** | Drills to the other side of the sketch plane | Off |
| **Four corners** | The same hole in all four corners of a rectangular face (see [Four corners](topic:holes#four-corners)) | Off |

Holes drill into the material, square to the sketch plane. A blind hole's depth is measured from where the hole starts, which is the sketch plane unless you set **Start**; its bottom is flat.

The counterbore must be wider than the hole ("The counterbore must be wider than the hole.") and, for a blind hole, shallower than it ("The counterbore must be shallower than the hole.").

## Where a hole starts

This is in the lab build. **Start** lets one sketch of points place holes at another height, such as on a step below the face you sketched on:

- **Offset from the sketch plane**: type **Start offset (mm)**. A positive number moves the start the way the hole is drilled (into the body); a negative one moves it back. **Reverse direction** flips both.
- **From a face or plane**: click **Pick**, then a flat face or a reference plane. It must be parallel to the sketch. A slanted one is refused ("The face or plane it starts from is not parallel to the sketch. …"), and so is a curved face. Until you pick one, the hole says "Pick the face or plane this feature starts from." The hole follows the face when the model changes.

The counterbore, countersink, nut pocket, thread and depth are all measured from the start. **Four corners** takes the corners of the face at the start. Where the start is under the surface, the material between the surface and the start is cut too, as wide as the hole's mouth, so a hole never leaves a closed cavity. A face that points the other way, such as the underside, also needs **Reverse direction**. The drawing's hole table and Inspect holes follow the start. The exported macro leaves such a hole out and says so. A part with one saved back to BimCraft goes as a mesh only.

## Bolt circle

Holes placed round a flange or a round boss end: when every hole of one Hole feature is on a face with a round outline, and all of them are the same distance from its middle, the right panel shows **Bolt circle** with the diameter of the circle through them. Four holes 30 mm from the middle read **Bolt circle 60 mm**. It is measured to the middle of each hole, as are the sketch dimensions to a hole. It needs two holes or more. Move one hole to another distance and the line goes away; a rectangular face never shows it. The figure is read from the built part and cannot be typed: to change it, move the sketch points. It is in the lab build.

## Four corners

Tick **Four corners** to make the hole in all four corners of a face at once, as one feature in the history. It is in the lab build.

1. Put one sketch point anywhere on the face and choose {{ui:Hole}}. The point only says which face; its position is not used.
2. Tick **Four corners** and type **Edge distance across (mm)** and **Edge distance up (mm)** (5 and 5 to start). Each is measured from the face's edge to the hole's center.

The positions follow the face: make the plate longer and the holes move with its corners. Every hole type works, including nut pocket and heat-set insert. The face must be bounded by a rectangle. A triangle, a face with rounded or cut corners and a round face are refused, as are distances at which a hole would break an edge, run into its neighbor, or break into another opening or boss on the face. A magnet pocket has the same tick (see [Magnet pocket](topic:printed-hardware#magnet-pocket)). The macro export does not write a hole in four corners and says so. With Exact Solids on, a part with one is built by the standard kernel. A part with one does not open in earlier versions of PartCraft.

**Try it.** Extrude a 40 x 30 rectangle 5 mm. Put one point on its top face, choose {{ui:Hole}} and tick **Four corners**: four 6 mm holes appear, 5 mm in from the edges, so their centers are 30 apart one way and 20 the other. Type 2 as an edge distance and it is refused, because a 6 mm hole needs more than 3 mm.

## Follow the part's Print clearance

Tick **Follow the part's Print clearance** on a Hole (plain, counterbore, countersink, a screw's clearance hole, nut pocket) and every diameter is built larger by twice the part's Print clearance, so a printed hole fits the pin it was drawn for. A 6 mm hole with a 0.20 gap is made 6.40 mm. Depths do not change. The panel shows the size drawn and the size made; a diameter you type is the drawn size, and an equation on it keeps working (the gap is added after). Drawings, callouts and the hole table show the drawn size, with a note of the clearance under the hole table.

A new hole starts ticked only when the part has a Print clearance (set it in **Check for 3D printing**); holes made before are not ticked. A tapped hole does not have the tick: its thread follows the part by itself. A part with a following hole is saved so that an older PartCraft refuses it with words rather than make the hole smaller. Slots, sheet metal holes and holes cut from a sketch do not follow. See [Gap ladder](topic:gap-ladder).

## Print shape: sideways holes without supports

The top of a round hole that lies on its side sags when printed. **Print shape** gives such a hole a roof the printer can build.

| Choice | What is cut |
|---|---|
| **Round** | The plain round hole (the default) |
| **Teardrop** | The circle with two straight slopes meeting at a point above it |
| **Flat roof** | The same slopes cut off level with the top of the circle; the flat top prints as a short bridge |
| **Automatic by size** | Round up to **Round up to (mm)** (16 to start), a teardrop above it |

**Roof angle between the slopes** is 90° to start (each slope 45° from upright) and can be 60 to 120°. The round part keeps the hole's diameter, so a pin fits as before.

The roof of a wide hole stands higher than the round hole did (10 mm radius: 4.1 mm higher as a 90° teardrop), and PartCraft does not check the wall above it. **Roof angle** and **Round up to** can be driven by an equation.

The roof points up the print direction, which in PartCraft is **+Y** (STL and 3MF turn it to the printer's Z). If you mean to print the part lying another way, the roof will not face up. A hole within 45° of the print direction is not sideways and is cut round; the panel says so.

Print shape is for **Simple** holes. A tapped, countersunk, counterbored, nut pocket, insert or screw hole, a taper and a far side are refused in words. A pattern or mirror of the hole copies the cut as it is, so a copy turned by a circular pattern or a mirror turns its roof too. The standard kernel builds it; with Exact Solids on, a part with a roofed hole is built by the standard kernel as a whole. The macro export writes the hole round and says so. A part with a print shape does not open in earlier versions of PartCraft.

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

**The other metric sizes** (M3.5, M4.5, M14, M18, M22 and M27 to M52). "none" means PartCraft has no figure for that size: {{ui:Screw size}} does not offer it for the hole type that needs it, and changing the **Type** of a hole that already has that size is refused in words.

| Screw | Close / Normal / Loose fit ⌀ | Socket head ⌀ / height | Flat head ⌀ (90°) | Nut across flats / thickness |
|---|---|---|---|---|
| M3.5 | 3.7 / 3.9 / 4.2 | none | none | 6/2.8 |
| M4.5 | 4.8 / 5 / 5.3 | none | none | none |
| M14 | 15 / 15.5 / 16.5 | 21/14 | 30.8 | 21/12.8 |
| M18 | 19 / 20 / 21 | none | none | 27/15.8 |
| M22 | 23 / 24 / 26 | none | none | 34/19.4 |
| M27 | 28 / 30 / 32 | none | none | 41/23.8 |
| M30 | 31 / 33 / 35 | 45/30 | none | 46/25.6 |
| M33 | 34 / 36 / 38 | none | none | 50/28.7 |
| M36 | 37 / 39 / 42 | 54/36 | none | 55/31 |
| M39 | 40 / 42 / 45 | none | none | 60/33.4 |
| M42 | 43 / 45 / 48 | 63/42 | none | 65/34 |
| M45 | 46 / 48 / 52 | none | none | 70/36 |
| M48 | 50 / 52 / 56 | 72/48 | none | 75/38 |
| M52 | 54 / 56 / 62 | none | none | 80/42 |

A part that uses one of these sizes does not open in earlier versions of PartCraft.

**From public standards:** the clearance holes (ISO 273: fine, medium and coarse series), the socket head cap screw's head (ISO 4762), the flat head screw's head at its sharp corner (ISO 10642) and the hexagon nut (ISO 4032). Check them against the edition your work calls for.

**Our own allowances:** the counterbore is the head plus 0.5 mm across up to M5 and 1 mm above, and the head's height plus 0.4 mm deep.

For M2, M2.5 and M24 there is no flat head table: with **Countersink** the panel says so and changes no size. The other metric sizes are in the table above.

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

**Clearance from** says where an inch hole's clearance diameter comes from. **Inch standard table** is the start for a new hole with an inch screw: close, normal and loose clearance holes by ASME B18.2.8, and, for **Countersink**, the 82° flat head's diameter at its sharp corner by ASME B18.6.3. For a 1/4 screw that is 6.756, 7.137 and 7.544 mm (0.266, 0.281 and 0.297 inch), and a flat head of 0.507 inch. **Our rule** is close = the screw's diameter + the larger of 0.006 inch and 1/32 of the diameter; normal = + the larger of 0.012 inch and 1/16; loose = + the larger of 0.024 inch and 3/32. A hole saved by an earlier PartCraft keeps our rule and its sizes until you change the choice. The table does not list #12 or 9/16 (they keep our rule), nor a flat head for 9/16 inch and larger (the head is our starting value). The figures were compared with published charts of the standards, not with the standards themselves: check them against the edition your work calls for. A flat head socket screw has a larger head than a flat head machine screw: type its size.

**The other figures:** the socket head cap screw's head (ASME B18.3; none for #12). The counterbore's extra width and depth are starting values of ours. A nut pocket has no inch table: the panel says so and changes no size.

A part with an inch screw does not open in a PartCraft too old to know the size. One sized by the standard's table needs this version or a newer one.

## A taper on a hole

A simple hole has a **Taper angle**. Positive narrows the hole with depth, as a taper pin's seat or the draft of a moulded hole; negative widens it. **Diameter** is the diameter at the face you sketched on, and the hole's wall is one cone. Both kernels build it. A taper that would close the hole before it reaches its depth is refused, with the depth at which it would reach zero. The field shows on **Simple** and **Tapped** holes; a counterbore or countersink keeps a straight bore. A tapped hole with a taper leans its tap drill and its thread together, from 0.5° to 15° a side; to thread a tapered simple hole yourself, see [A thread on a cone](topic:threads#a-thread-on-a-cone). A part with a taper says file version 39. Pipe threads, parallel (G) and tapered (R, Rc, NPT), are on [Threads](topic:threads). Not built: a taper on a hole in a curved face is untested on the exact kernel.

## Nut pocket

A hole with a six-sided recess at the face you sketched on, that holds a hexagon nut. **Pocket across flats** is the nut's width plus the **Gap round the nut** on both sides, and **Pocket depth** is the nut's thickness plus the gap. The gap starts at 0.2 mm. **Turn of the hexagon** rotates the pocket; at 0 a corner points along the sketch's horizontal axis. M3 gives a pocket 5.9 across and 2.6 deep round a 3.4 mm hole. The mesh kernel builds it; with Exact Solids on, a part with a nut pocket is built by the mesh kernel as a whole.

**Thin nut.** With a metric screw size, tick **Thin nut** and the depth is taken from the thin column below. These are **our own typical thicknesses** for thin hex nuts, not a standard: measure your nut and type over **Pocket depth** if it differs. The width across the flats is the same as for the full nut. Thin nut, the pocket below the face and the side slot are in the lab build. Square nuts are not built.

| Screw | M2 | M2.5 | M3 | M4 | M5 | M6 | M8 | M10 | M12 | M16 | M20 | M24 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Thin nut thickness | 1.2 | 1.6 | 1.8 | 2.2 | 2.7 | 3.2 | 4 | 5 | 6 | 8 | 10 | 12 |

**Pocket below the face (mm)** starts the pocket that far under the face, for a nut held inside the part. At 0 the pocket is open at the face.

**Slide the nut in from the side.** Next to **Slot to side face** choose {{ui:Pick side face}} and click a flat face that runs along the hole. A slot as wide as the pocket (the nut's width plus the gap on both sides) and as tall as the pocket is deep is cut from the pocket out through that face. The nut's flats follow the slot, so **Turn of the hexagon** is not used. {{ui:No slot}} removes it. To add a slot to a hole you already have, set its **Type** to **Nut pocket** and pick the face. The face is refused when it does not run along the hole, or when the slot's mouth would not lie wholly on it. With a slot and no depth below the face, the slot is also open on top.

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

## Rivet nut

A wall too thin to tap takes a thread from a rivet nut: a threaded sleeve pushed through a hole and squeezed so it grips the wall. Set **Type** to **Rivet nut** and pick the **Screw size**, M3 to M10. PartCraft makes a plain round hole, **Through all**, and measures the wall to say which grip range fits. A rivet nut of the same thread is in [Standard part](topic:standard-parts).

| Thread | Hole ⌀ | Flange ⌀ | Flange height | Body length (short grip) | Grip ranges |
|---|---|---|---|---|---|
| M3 | 5.0 | 7.5 | 0.8 | 9.0 | 0.5 to 2.0, 2.0 to 3.5 |
| M4 | 6.0 | 9.0 | 0.8 | 10.5 | 0.5 to 2.5, 2.5 to 4.5 |
| M5 | 7.0 | 10.0 | 1.0 | 12.0 | 0.5 to 3.0, 3.0 to 5.5 |
| M6 | 9.0 | 13.0 | 1.5 | 14.5 | 0.5 to 3.0, 3.0 to 5.5 |
| M8 | 11.0 | 16.0 | 1.5 | 16.5 | 0.5 to 3.0, 3.0 to 5.5 |
| M10 | 13.0 | 19.0 | 2.0 | 20.0 | 1.0 to 3.5, 3.5 to 6.0 |

All in millimeters. **These are our own typical starting sizes for round-body, flat-flange steel rivet nuts, not a standard: check the maker's sheet.** Rivet nuts differ from maker to maker. The hole is the body diameter plus 0.1, and the body of the longer grip range is 2 mm longer. Type over **Diameter (mm)** for your own nut; the label says **typed** and {{ui:Back to table}} restores it. **Follow the part's Print clearance** works as for other holes.

**How the wall is measured.** At each rebuild PartCraft follows the hole's axis from the face it enters to where it first comes out, on the body as it is when the hole is cut. In a tube that is the first wall only. The range that holds the wall is chosen and shown under the fields, for example "Grip range 0.5 to 3.0 mm chosen for a wall of 2 mm"; a wall exactly on the border takes the shorter body. Change the wall and the range follows. **Grip range** lets you pick one by hand; it is then kept and marked **typed**.

| Message | What it means |
|---|---|
| "the wall is 8 mm, thicker than the thickest grip range (up to 5.5 mm) by 2.5 mm" | No body of this thread holds the wall. Use a larger thread, or thin the wall |
| "the wall is 0.3 mm, thinner than the thinnest grip range" | The nut cannot clamp such a wall |
| "the grip range picked by hand … does not hold a wall of …" | Pick the other range, or return to **From the wall** |
| "a hole centre is 4 mm from an edge of the face, closer than one flange diameter" | The flange would sit at or over the edge, and the wall may split when the nut is squeezed |
| "the walls are … and no one grip range holds them all" | One Hole feature has points on walls of different thickness: make separate holes |
| "the wall could not be measured here, so no grip range was chosen" | Pick the **Grip range** by hand and check the wall yourself |

A blind hole is allowed in a thick part when its depth is at least the body length plus 1 mm; no grip range is chosen for it, since there is no wall to clamp. A rivet nut hole takes no taper, far side or print shape, and only M3 to M10. A drawing's hole callout and hole table read, for example, "Rivet nut M5, grip 0.5 to 3.0, Ø7 THRU". A part with a rivet nut hole does not open in earlier versions of PartCraft.

Not built: hexagonal or countersunk rivet nut bodies, inch sizes, the shape of a rivet nut after it is squeezed, and a check for the setting tool.

## A bolt circle

For holes evenly spaced round a center, make **one** hole and pattern it: select the Hole feature, then choose {{ui:Circular}} (see [Pattern and mirror features](topic:patterns-mirror)). The pattern follows when you change the hole's size.

## When holes go the wrong way

- "There is nothing to drill on that side of the sketch. Try reversing the direction." The sketch sits on the far side of the material. Tick **Reverse direction**.
- "Put sketch points where the holes go (Point tool), then make the hole." The sketch has no loose points. Line ends and circle centers do not count.
- "There is nothing to drill yet." A hole needs a solid. Make a boss first.

## Holes in assemblies

Each hole has an axis. In an assembly, **Center on** can put a joint on a hole's axis, listed as "Hole1, hole 2", so a pin or bolt part lines up with it. See [Build an assembly](topic:build-assembly).

## Inspect holes: a list of every hole

**Inspect holes** lists every hole in the part with its size, depth, stages and thread, and shows which holes are alike. A thread that came in as modeled grooves in an opened file is not a hole of the history; [Find threads](topic:threads#find-threads-in-an-opened-file) reads those and turns them into tapped holes and threaded shafts. Choose {{ui:Views}}, then {{ui:Inspect holes}} (in the ribbon: **Evaluate**, then **Measure**), or find it by name in the command search. It is in the lab build.

The list has one row for each hole, pattern and mirror copies included:

| Column | What it shows |
|---|---|
| **No.** | The hole's number in this list |
| **Kind** | Plain, Counterbore, Countersink, Tapped, Nut pocket, Heat-set insert, Screw into plastic or Rivet nut; a counterbore and a countersink with their sizes. A hole with more than one stage shows the count, such as **3 stages**, and that text when you rest the pointer on it |
| **Diameter** | The diameter as drawn (a tapped hole: its tap drill), in the part's unit |
| **Depth** | The depth, or **Through** |
| **Far side** | The counterbore or countersink where a through hole comes out |
| **Thread** | The thread's name, such as M8×1.25 or 1/4-20 UNC, with its depth when it is shorter than the hole |
| **Hand** | **Right** or **Left**: which way the thread turns |
| **Same as** | A letter: holes with the same letter have the same stages |

Click a row (or move with the arrow keys) to highlight that hole on the part: its walls, and a ring at each end that shows through the part. {{ui:Save as CSV}} saves the rows for a spreadsheet. The list follows the part when you change it.

**Stages.** The arrow beside a hole's number opens the stages of that hole, from the mouth inward: countersink, counterbore, nut pocket (its width across flats), heat-set insert or rivet nut seat, bore, thread (size, hand and depth) and the counterbore or countersink on the far side. Each line has its diameter, its depth and how far from the mouth it starts. The last stage of a through hole reads **Through** with the measured length of the hole. {{ui:Open all}} and {{ui:Close all}} open and close every hole.

**One stepped bore from several steps.** Holes made by separate {{ui:Hole}} steps that lie on one axis in one body and touch or overlap are listed as one hole. The wider stage wins where two overlap, the row names every step, and a click highlights them all. Holes on one axis that do not touch, such as one in each of two opposite walls, stay separate rows.

**Same as.** Two holes get the same letter when all their stages agree: kind, diameter and depth to within 0.01 mm, angle to within 0.1°, and thread size, depth and hand. Where the holes are does not count.

**Compare two holes.** Click one row, then Ctrl-click (Command-click on a Mac) or Shift-click a second one; from the keyboard, Ctrl+Space on the second row. Their stages appear side by side under the list, each difference marked with its size, such as **Depth +0.5 mm** (the second hole against the first). Where the holes have a different number of stages, the line names the stage one of them lacks.

**The saved columns.** First the columns of the list with a **Note** column, then **Stages** (how many), **Same as**, and for each stage, up to the most any hole has, its kind, diameter, depth and distance from the mouth.

**Threads and mirrors.** A thread that is only noted (not **Modeled**) has no turns in the model, so the hand is the callout's and the row says so. A **Modeled** thread is read from the model itself. Mirroring a body, or making the part's opposite hand, turns a modeled right-hand thread into a left-hand one while its callout still reads right-hand: the row shows **Left** and says that the two differ. Check such a hole before you order a screw.

**What is listed.** Holes made by {{ui:Hole}}, and threads on round bores made with **Thread**, whatever made the bore. A round hole from a sketch cut with no thread, or one that came in an imported file, is not listed, as in a drawing's hole table. Suppressed features are not listed.

## Countersunk holes

Set **Type** to **Countersink** and pick a **Screw size**, or type **Countersink ⌀** (at the surface) and **Countersink angle**: 90° (ISO metric flat-head screws) or 82° (inch screws). The table's diameter is the head at its sharp corner; to sink the head a little below the surface, type a larger one. The cone's face is named "countersink" in the panels.

## Tapped holes

Set **Type** to **Tapped**. **Thread family** starts at ISO metric: choose the **Thread**, M2 to M24 coarse. The hole is drilled at the tap drill size from the table below (nominal diameter minus pitch, to the drill series, as ISO 2306 lists for a 6H thread); the **Diameter (mm)** box is not used. For a blind hole, **Thread depth (mm)** sets how deep the thread goes.

| Thread | M2 | M2.5 | M3 | M4 | M5 | M6 | M8 | M10 | M12 | M14 | M16 | M18 | M20 | M22 | M24 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Pitch | 0.4 | 0.45 | 0.5 | 0.7 | 0.8 | 1 | 1.25 | 1.5 | 1.75 | 2 | 2 | 2.5 | 2.5 | 2.5 | 3 |
| Tap drill ⌀ | 1.6 | 2.05 | 2.5 | 3.3 | 4.2 | 5 | 6.8 | 8.5 | 10.2 | 12 | 14 | 15.5 | 17.5 | 19.5 | 21 |

In the lab build, **Thread family** also offers Unified coarse (UNC), Unified fine (UNF), Whitworth (BSW), G, Rc, Rp and NPT pipe threads and Acme, with their sizes (see [Threads](topic:threads)). The hole for one of these is bored at the major diameter less one pitch, such as ⌀5.08 mm for 1/4-20 UNC or ⌀11.82 mm for G 1/4. That is a working rule, not a drill size from a table. An Rp hole is bored at the thread's minor diameter, ⌀18.631 mm for Rp 1/2. An Rc or NPT hole is drilled straight at the thread's minor diameter at the mouth less a sixteenth of its gauge length. The **Screw size** list of the other hole types has the metric and the inch sizes.

The thread is **cosmetic** at first: the model has the drilled hole, the view draws the thread's major diameter as dashed circles, and the drawing sheet carries the callout as a note, such as "4× M8×1.25 - 6H, thread through". A STEP, STL or 3MF export has the drilled hole only, unless you choose to [cut cosmetic threads in the file](topic:threads).

Tick **Modeled** to cut the real helical thread into the hole, for 3D printing. **Clearance (mm)** makes it that much larger all round, so a printed bolt fits: 0.1 to 0.2 mm suits most printers. See [Threads on shafts and bores, drawn or modeled](topic:threads), which also puts threads on shafts.

:::note
Counterdrilled and slotted holes, dryseal pipe threads and tapered threads other than Rc and NPT, and metric fine-thread tables are not built yet.
:::
