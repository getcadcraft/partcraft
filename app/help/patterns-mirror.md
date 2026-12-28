---
title: Pattern and mirror features
summary: Repeat features in a row with Linear, round an axis with Circular, and copy features or the whole body across a plane with Mirror.
section: tasks
order: 70
keywords: gap between copies, spacing between pieces, clear distance, move a copy, move one instance, offset single copy, repeat picked faces, pattern faces, pattern a hole, pattern a rib, whole feature, pattern without history, pattern on STEP, skip copies, keep inside, boundary, spacing step, angle step, size step, size step on bodies, graded pattern, skip path pattern copies, suppress instance, leave out copy, pattern, linear pattern, circular pattern, polar array, array, mirror, symmetric, copy features, bolt circle, seed, mirror body, both sides, symmetric pattern, up to face, up to a point, fill a length, equal spacing, total length, path pattern, joined curve, surfaces curve
---

Patterns and mirrors copy features you have already built. The copies are part of the history: change the original and the copies follow.

What gets copied is what the feature does: a boss pattern adds material, a cut or hole pattern removes it. Patterns can be patterned and mirrored again. An imported STEP solid can be copied too; fillets, chamfers and shells cannot.

## Linear pattern

1. Select the feature to copy in the history (for example a Hole or a Cut). With nothing selected, the last solid feature is used.
2. Choose {{ui:Linear}}. Three copies appear 20 mm apart along X.
3. In the right panel, set:

| Setting | What it does | Default |
|---|---|---|
| **Features to copy** | Tick every feature to copy. Only features above the pattern are listed | The selected feature |
| **Direction** | X axis, Y axis, Z axis, a line or centerline from any earlier sketch, the axis of a revolve, or a picked edge | X axis |
| **Spacing (mm)** | Distance between neighbors | 20 |
| **Count** | Total number, **including the original** (1 to 1000) | 3 |
| **Reverse direction** | Copies go the other way | Off |

### Drag the spacing in the view

With a Linear pattern selected (Spacing, not both sides), an arrow stands on the second copy. Drag it along the direction: the spacing follows in whole millimetres, the number beside the arrow and the **Spacing** field change with it, and the drag is one undo step. Press Esc during a drag to put the old value back. Type a number in the box beside the arrow (or in the field) and the arrow moves to it; a typed value is kept exactly, such as 12.5. There is no arrow when the spacing is worked out from a length, a face or a point, when both sides are on, or when the spacing is tied to an equation. A copy you skipped has no arrow (do not skip copy 1 if you want it). This arrow is for the first direction. In the lab, the second direction's spacing and the layer spacing have arrows of their own: see [Layers](topic:patterns-mirror#layers). There are no arrows when the pattern copies bodies.

### Use an edge as the direction

1. Click a straight edge of the part in the view. The right panel says **Edge** and shows its length.
2. Choose {{ui:Linear}}: the pattern runs along that edge.

Or select the pattern, pick an edge, and choose "Picked edge (use the one picked now)" in **Direction**. A picked edge is fixed in space: it does not follow later changes. A sketch line follows its sketch.

## A second direction (a grid)

A linear pattern can repeat in a second direction too. In its panel, give **Second direction: copies** a number above 1 (1 means none). Then choose the **Second direction** (the first direction's choices) and its **spacing**; a negative spacing goes the other way. A 3 x 2 grid has six places, the original included. Copies are numbered along the first direction and then along the second: copy 4 of a 3 x 2 grid is the first one in the second row, and the skip list below uses these numbers. It works the same on the default kernel and on Exact Solids; with **Copy bodies** on (Exact Solids) every place is a new body. A pattern with a second direction is saved as file version 8, so an older PartCraft says so instead of building one row; a pattern without it is unchanged.

A plate opened from a STEP or mesh file and [made editable](topic:open-meshes#a-plate-with-holes-made-editable-016-in-the-lab) gets these patterns for its equal holes, so their counts and steps can be changed.

## Layers

This is in the lab. A **Linear** or **Circular** pattern can stack itself in layers, so one pattern makes several rows above one another or several rings up an axis. In the pattern's panel, set **Layers** to the number of layers, the first one included (1 means none), and **Layer spacing (mm)** to the distance between them. A minus spacing goes the other way.

| Pattern | Which way the layers go |
|---|---|
| **Circular** | Along the pattern's axis |
| **Linear** with a second direction | The **Layer direction** you choose. It starts as **Square to both directions** (first crossed with second: X and Y give Z). **Reverse direction** turns the row round, not the layers |
| **Linear** with one direction | The **Layer direction** you choose. It starts as the world axis most square to the pattern direction |

**Layer direction** takes the same choices as the other directions: an axis, a line of a sketch, a reference axis or plane, or a picked edge. The layer spacing is measured along it, and a minus goes the other way. With a second direction the layers may also run in the plane of the first two; the copies then land in that plane. Choose **Square to both directions** again to go back. If the line or feature it points at is deleted, the pattern says so, as for the other directions.

A selected linear pattern shows an arrow for the layer spacing and, with a second direction, one for that direction's spacing. Drag an arrow to change the distance, or type it in the box beside it. The second direction's arrow shows for a plain spacing above 0 without **Both sides**, like the first direction's.

A 3 x 2 grid with 3 layers has eighteen places. Copies are numbered through the first layer (which keeps the numbers it had without layers), then the second, and so on, so copy 8 of that grid is in the second layer, and a skip list still means what it meant. **Layers** and **Layer spacing** take parameters and equations.

A pattern with layers may have 1000 places at most. Two parallel directions leave no direction square to both, so the pattern says so unless you choose a **Layer direction**. A part that uses layers is saved as file version 140, so an older PartCraft says so instead of building one layer; a layer direction of its own on a two-direction pattern saves as version 196. A SolidWorks macro leaves such a pattern out and says so.

Not built: layers for **Point**, **Path** and assembly patterns, and **How far** choices for the layer direction.

## Rings

A circular pattern can repeat outward in **Rings**. Set **Rings** to 2 or more (1 = one ring, as before) and give the **Ring spacing** in millimeters. Ring 0 is the pattern as it is; ring 1 is the same pattern moved outward from the axis by one spacing, ring 2 by two, and so on. Each copy moves along the line from the axis through the middle of the box round the features to copy (the point it already turns about the axis), then turns as before.

| Setting | What it does | Default |
|---|---|---|
| **Rings** | How many rings, 1 to 20 | 1 |
| **Ring spacing (mm)** | How far each ring is moved out; must be above 0; a parameter or equation can drive it | 10 |
| **Copies on each ring** | **Same number on every ring**, or **More copies on longer rings** | Same number |

**More copies on longer rings** gives ring k about the Count times its radius over ring 0's radius, never fewer than the Count, spread evenly over the same angle. The spacing along a longer ring stays close to ring 0's. When the **Angle** is less than 360 the first and last copies of every ring stay on the end angles (the count is then 1 plus the Count less 1 times the radius ratio, rounded).

### Example
A plate with one 4 mm hole 15 mm from the middle: Circular pattern about the Z axis, Count 6, **Rings** 3, **Ring spacing** 10, **More copies on longer rings**. The holes lie at radius 15, 25 and 35 with 6, 10 and 14 holes, 30 in all. With **Same number on every ring** there are 18.

### A feature on the axis
When the feature to copy stands on the axis, ring 0 is that feature alone, and rings 1 to the number of Rings lie that many spacings out along the world X direction made square to the axis (the world Y direction when the axis is X). With **More copies** ring k has Count times k copies. For a boss on the axis, Count 6, 2 rings, spacing 12, more: the boss alone in the middle, 6 at 12 mm and 12 at 24 mm.

### Copy numbers and the limit
The numbers used by **Skip copies** and by values per copy run through ring 0 first (as they do without rings), then ring 1, and so on; with **Layers**, the rings of the first layer come first. Places across all rings and layers are at most 1,000; more is refused in words. A copy of a cut that lands off the part cuts nothing, as ever. With **More copies** the total is known after the part builds, so the note under the rows shows the Count times the rings until then.

A part that uses rings is saved as file version 149, which older versions refuse.

**Not built:** rings for sketch, point, path and assembly patterns; dragging the ring spacing in the view.

## Both sides

This is in the lab. A linear pattern can put copies on both sides of the original, for example a row of slots around one in the middle of a plate. Tick **Both sides** in its panel. **Copies the other way** says how many go back; it starts the same as **Count** minus 1 and follows **Count** while the two match. **Count** still means the original and the copies ahead of it, so **Count** 3 with 2 the other way makes five.

With a second direction there is a **Second direction: both sides** box of its own.

**Copy numbers.** The copies ahead keep their numbers, so a skip list means the same before and after you tick **Both sides**. The copies behind are numbered after all the copies ahead (and after those of the second direction), nearest first: with **Count** 3 and 2 the other way, copies 1 and 2 are ahead and copies 3 and 4 behind. Because they follow on, changing a count gives the copies behind new numbers; check the skip list if you skipped one of them.

## Spread up to a face or a point

This is in the lab. Instead of typing a spacing, say where the row has to end and let the spacing be worked out. Set **How far** in the pattern's panel:

| How far | What it does |
|---|---|
| **Spacing** | The spacing you type, as before |
| **Total length** | The last copy sits that far from the original; the copies between are spread evenly |
| **Up to a face** | The copies spread evenly up to a flat face or a plane: choose a plane in **Up to face**, or press its pick button and click a flat face |
| **Up to a point** | The copies spread evenly up to a corner or a point: press the pick button and click an edge near the corner you mean, or click a reference point. A click on a face takes that very spot, which then stays where it is when the part changes. Sketch points cannot be clicked |

**Gap (mm)** keeps the last copy that much short of the face or point. The spacing is (distance minus gap) divided by (Count minus 1). The **Spacing (mm)** box turns gray and keeps what you typed; the line under it shows the spacing in use. Change the part and the copies spread again.

The distance runs along the pattern direction from **the middle of the copied features** (the center of the box around them). The gap is measured to that middle, not to the edge of a copy: for a 10 mm wide slot with a gap of 20, the slot's edge is 15 mm short of the end.

With **Both sides**, the copies ahead spread to the end and the copies behind use the same spacing. The second direction has the same choices; because it has no **Reverse direction** box of its own, an end that lies the other way is reached with **Second direction: reverse**.

**Total length**, **Gap** and **Copies the other way** take parameters and equations like other sizes.

The feature fails and says why when the face runs alongside the pattern direction, when the end is not ahead of the original (use **Reverse direction**), when the gap is as long as the distance, or when **Count** is below 2.

A part that uses **Both sides** or any **How far** choice other than **Spacing** is saved as a newer file version, so an older PartCraft says so instead of building the typed spacing to one side. A SolidWorks macro leaves such a pattern out and says so. Up to a curved face is not built, and **Circular** patterns do not have these choices. A face that is not square to the direction is measured along the direction to its plane.

### Example: slots that follow the plate

1. Make a plate 200 mm long, 60 mm wide and 5 mm thick, with its length along X. Cut a slot through it, 6 mm wide and 20 mm long, with its middle 20 mm from one end.
2. With the slot's cut selected, choose {{ui:Linear}}. Set **Count** to `5`.
3. Set **How far** to **Up to a face**. The pattern reports that no face is picked yet. Press the pick button beside **Up to face** and click the far end face of the plate (a view from the right shows it square on).
4. Set **Gap (mm)** to `20`. Five slots sit 40 mm apart, the last one's middle 20 mm short of the end.
5. Make the plate 260 mm long. The slots spread again, 55 mm apart.

## The gap between the copies as the spacing

This is in the lab. A **Linear** pattern's typed spacing is normally the step, from one copy to the same place on the next. Tick **Spacing is the gap between the copies** in its panel and the number means the free room between neighbours instead. One box covers the first direction, the second direction and the layers; the labels read **Gap**, and the number you typed stays as it is.

**What is measured.** PartCraft takes the size of what is repeated along each direction from the built shape itself (not from the box round it along X, Y and Z), so a slanted row and a round boss are right too. The step is that size plus the gap. The line under each box says both, for example `piece 12.5 mm, step 14.5 mm`. Change the boss from 12.5 to 20 wide and the gap stays 2 while the step becomes 22. A gap of 0 puts the copies face to face, and they join into one solid. The drag arrow in the view changes the gap.

| Choice | With the box on |
|---|---|
| **How far: Spacing** | The step is the piece plus the gap |
| **How far: Total length** | The outer faces of the first and last copy are that length apart; the line shows the gap that results. A length too short for the pieces is refused |
| **How far: Up to a face** or **a point** | The copies are placed as without the box; the line shows the gap |
| **Spacing step** | The gap grows by the step |
| **Size step** | Each gap is still the typed gap, worked out from the two neighbours' own sizes |
| **Layers** | **Layer gap** is the free room between layers |

The sign of the number still turns the row round, as it does without the box; its size is the gap. Equations and parameters can drive it. In a part script write `part.pattern(boss, { count: 4, gap: 2, dir: "x" })`, and for a grid add `count2`, `dir2` and `gap2`; in the command chain write `row 4 gap 2 x`; a script step and an assistant use `spacingIs gap`. Those written forms refuse a negative gap. A part with this box ticked is saved as file version 221, so an older PartCraft says the file is newer.

## Keep inside an outline

This is in the lab. A **Linear** or **Circular** pattern can keep only the copies that fall inside an outline you sketch, for example a field of holes in the shape of an ellipse or an L.

1. Draw a sketch with a closed outline, for example on the top face of a plate. It has to come before the pattern in the history.
2. Select the pattern. Under **Keep inside**, choose the sketch.
3. **Margin (mm)** keeps the copies that far inside the outline, 0 to 1000.

A copy is kept when its middle (the middle of the box round the features to copy, moved with the copy) lies inside, seen square onto the sketch. An outline inside the outline is a hole. The original is always kept. The panel counts them, for example "Inside the boundary: 41 of 95 copies." Edit the outline and the pattern follows. Copies keep their numbers, so **Skip copies** still works on the ones inside. Choose **None** to get every copy back. When no copy is inside, only the original is built and the pattern says so.

The sketch is something the pattern needs: it cannot be moved below the pattern, and deleting it takes the pattern with it, as with a pattern's other sources. Only the middle of a copy is tested, so a copy close to the edge can reach across the outline; raise **Margin** for that. Not built: keeping inside a face without sketching it, and a boundary on a Path or Point pattern.

## Spacing step, angle step and size step

This is in the lab.

- **Spacing step (%)** (Linear only) makes each gap that much larger than the one before: 20 gives gaps of 12, 14.4, 17.28 mm from a spacing of 12; -10 makes them shrink. It works with **How far** set to **Spacing**; with a face, a point or a length it is refused. With **Both sides** the copies behind mirror the gaps ahead.
- **Angle step (%)** (Circular only) makes each angle between copies that much larger than the one before: 20 gives 20, 24, 28.8, 34.56 and 41.47 degrees for six copies over an **Angle** of 100. The first angle is the one the pattern has without the step (**Angle** divided by one less than **Count**), so with a positive step the copies reach past the typed angle and with a negative step they stop short of it. With **Angle** at 360 the angles are scaled instead so the copies still fill the full turn, the last angle leading back to the original. The panel lists the angles. If the copies would go a full turn or more, or two would stand less than 0.001 degrees apart, the step says so and builds no copies. The count and angle arrows work as before; the angle arrow sets **Angle**, not the reach of the copies. **Reverse direction** turns the same angles the other way, and each ring uses its own count.
- **Size step (%)** makes each copy that much larger than the one before: 15 turns 4 mm holes into 4, 4.6, 5.29 mm and so on. The whole copy is scaled evenly. The point that stays put is the middle of the original on the plane of its sketch, so a hole stays on its face. The depth of a blind hole or boss scales too. The panel names the smallest and the largest copy.

The steps are in the pattern's right panel; all take -50 to 100 and start at 0. A second direction has steps of its own, **Second direction: spacing step (%)** and **Second direction: size step (%)**, and the two size factors multiply. A **Circular** pattern has the angle step and the size step; with **Rings** each ring starts at the original size. A copy smaller than a hundredth of the original, or more than 100 times it, is refused. A pattern of bodies takes the size step too (tick **Copy bodies** and choose the bodies, then set **Size step (%)**): each copy of the bodies is scaled about the middle of the box around the originals, moved as the copy is, so copy 1 of a body with a size step of 10 has 1.331 times its volume. Skipped copies stay skipped, and a copy that cannot be made at its size is named on the step. Patterns of bodies need an exact kernel (turn Exact Solids on). Not built: an angle or size step on Path, Point, sketch and assembly patterns. With the steps at 0 the file is written as before. These fields and **Margin (mm)** take numbers, not parameters or equations.

A part that uses **Keep inside**, a spacing step or a size step is saved as file version 162, and one with an angle step or a size step on bodies as version 192, so an older PartCraft says so instead of building every copy alike. A SolidWorks macro leaves such a pattern out and says so.

## Circular pattern

1. Select the feature to copy (for example one hole near the rim of a disc).
2. Choose {{ui:Circular}}. Six copies appear equally spaced all the way round.
3. Set:

| Setting | What it does | Default |
|---|---|---|
| **Features to copy** | As for Linear | The selected feature |
| **Axis** | X, Y or Z axis, a sketch line, the axis of a revolve, or a picked edge | The last revolve's axis if there is one, else the Y axis |
| **Angle (°)** | 360 spaces the copies equally all round. Less spreads them over that angle, first and last at the ends | 360 |
| **Count** | Total number, including the original | 6 |
| **Reverse direction** | Turns the other way | Off |

When **Angle** is less than 360, a curved arrow stands on the last copy: drag it to change the angle in whole degrees (the box beside it follows; typing wins). A full circle has no arrow. A Path pattern has no arrow yet.

The world axes pass through the origin. For a disc not centered on the origin, use a sketch centerline or a revolve's axis.

### Example: the eight bolt holes of a flange

1. Revolve the flange (see [Revolve a turned part](topic:revolve)) about the Y axis.
2. Sketch on the flange's flat top face, put one point on the bolt circle, and make a Hole.
3. With the Hole selected, choose {{ui:Circular}}. The axis is already "Axis of Revolve1".
4. Set **Count** to `8`.

## Path pattern along a Surfaces curve

A **Path pattern** puts copies of features or bodies along sketch curves and model edges. It can also follow one curve of the **Surfaces** workspace, such as a curve made with **Join curves** from two sketch curves and a part edge. **This is in the lab**, not in a released PartCraft yet. A Path pattern is built with Exact Solids, so turn Exact Solids on.

1. In **Surfaces**, choose {{ui:Join curves}}, pick the pieces and run it (see [Join curves](topic:nurbs-surfaces#join-curves)).
2. Back in the design workspace, start {{ui:Path pattern}} and tick the features to copy.
3. In the right panel, under the path, choose the curve in **Surfaces curve**. It is then the whole path: ticking a sketch or picking an edge replaces it again.
4. The copies start where the path passes nearest the original. If the message says the original sits at the end of the path, tick **Reverse direction**.

A **set distance** is measured along the path. **Straight-line distance** (in the lab) is measured straight from each copy to the next, so the gap you would measure between neighbors is the number you type: on an arc of 50 mm radius, a set distance of 20 leaves copies 19.867 mm apart, while a straight-line distance of 20 leaves them 20 mm apart. The distance is taken between the points of the path where the copies sit, so copies that keep a **fixed** direction are that far apart everywhere. If the copies do not fit on an open path, or would pass the first one on a closed path, the pattern says so and builds none. A part that uses it is saved as file version 141, so an older PartCraft refuses it.

**Equal**, **A set distance**, **Straight-line distance** and **Over a length** spacing and both orientations work along it as along any path, measured by arc length on the exact curve. A joined curve does not change when the curves or edges it was joined from change: join them again and choose the new curve. Editing the curve itself in Surfaces moves the copies. If the curve is deleted, the pattern says that it is missing and builds no copies; **Undo** in Surfaces brings it back, or choose another path. A part that uses a Surfaces curve this way is refused by an older PartCraft.

## Skip single copies

A Linear, Circular or Path pattern can leave out some of its copies, for example a bolt circle with one hole missing. Select the pattern in the history; the right panel has a **Skip copies** group. Copies are numbered from 1: copy 1 is the first copy after the original, and the last copy is **Count** minus 1 (a second direction or **Both sides** adds more numbers after these, see above). The original is the feature itself and cannot be skipped: turn that feature off instead.

There are three ways to the same list:

- **Type the numbers** in the **Skip copies** box: `2, 4-6` skips copies 2, 4, 5 and 6. Clear the box to bring every copy back. Something that is not a number or a range is refused and says so.
- **Tick a copy** in the list under it (**Copy 1**, **Copy 2** …). Ticked means skipped. The list is shown for patterns of up to 61 copies; for more, type the numbers.
- **Click copies in the view**: press the button, then click a copy in the 3D view. That copy is skipped and the page says which. Clicking the original, or anything that is not a copy of this pattern, changes nothing and says so. Press the button again to stop. To bring a copy back, untick it in the list.

What happens when you edit the pattern:

- **Spacing, angle, direction and reverse**: the numbers stay the same. Copy 3 is still copy 3, in its new place, and a skipped copy leaves a gap.
- **Count smaller**: the list is kept in the file, but only the numbers below the new count act. The panel says "Kept for later, beyond the count" for the others. Make the count larger again and the same copies are skipped again.
- **Undo** brings back the previous list, like any other change.

The skip list works the same on the mesh kernel and on Exact Solids, and is kept in the part file. A part with a skip list needs PartCraft 0.13 or later: an older version refuses the file instead of building every copy. A SolidWorks macro made from the part still builds the whole pattern (the macro report says which copies PartCraft skips). A Path pattern takes the same list in the same three ways (copy 1 is the first copy after the original, the last is **Count** minus 1), for features and for bodies, on Exact Solids; a part with a skipped Path-pattern copy needs PartCraft 0.14 or later (file version 47), and an older PartCraft refuses it instead of building every copy. A pattern of bodies also takes the list (checked for a Path pattern).

## Move single copies

One copy of a pattern can stand a little off its place without changing the others. In the pattern's panel, under {{ui:Move a copy}}, type the {{ui:Copy number}} (copy 1 is the first after the original; the numbers are those of Skip copies), the offset {{ui:X: along (mm)}}, {{ui:Y: across (mm)}} and {{ui:Z: up (mm)}}, and press {{ui:Move the copy}}. The list above shows each moved copy, for example "3: 4, 0, 0", with {{ui:Edit}} and {{ui:Reset}}. The original cannot be moved.

The offset is added to the copy's pattern place, so changing the spacing, angle or count keeps it. The directions are the pattern's own:

| Pattern | X: along | Y: across | Z: up |
|---|---|---|---|
| Linear | the way the copies run | square to the other two | the world axis most square to along (with a second direction: square to both) |
| Circular | round the circle, on the tangent, the way the pattern turns | outward from the axis | along the axis |
| Point | X of the sketch of points | Y of that sketch | square to the sketch |
| Path | the path's direction at the copy | square to the other two | the world axis most square to along |

A moved copy that leaves the body or lands on another copy is built as you asked. Skipping a copy does not renumber the others. A number that the pattern does not have at the moment stays in the list and acts again when the count grows. Choosing another sketch for a Point pattern clears the list. A part with a moved copy is saved as file version 176, which older versions of PartCraft refuse with a message. New in 0.16, in the lab.

## Repeat picked faces

A {{ui:Linear}} or {{ui:Circular}} pattern can repeat faces of the solid instead of features: a hole, a pocket, a boss, a fillet or a rib. It works on an opened STEP solid, on a part whose history was dropped, and on a part you built yourself.

1. Click a face of the thing to repeat, for example the wall of a hole, and choose {{ui:Linear}} or {{ui:Circular}}. On a body with no history the pattern starts with that face. On a part with history, choose **Repeat: Faces** in the right panel and click the faces.
2. **Whole feature** is on: one clicked face takes all the faces of its hole, pocket, boss or rib. With it off, only the faces you clicked are taken. The faces must be joined to each other.
3. Set the direction or axis, count and spacing as for any pattern. A second direction, layers, rings, Both sides, How far, skipped copies, Keep inside, spacing and angle steps and the arrows work the same way. A size step does not.

### Example: a row of holes on an opened plate

Open a STEP plate 100 x 60 x 8 mm that has one 6 mm hole at (10, 10). Click the hole wall, choose {{ui:Linear}}, set **Count** 5 and **Spacing** 20, then **Count (second direction)** 3 with Y axis and 20 mm. The plate has 15 holes, and its volume is the plain plate less 15 cylinders.

### What each copy needs

A copy that does not fit is left out, and the step names it, for example "Copies 1, 4 of 5 would leave the body and are skipped."

- It lies inside the box round the body.
- A hole or pocket has material to cut: at least 99.9 percent of the copy is inside the solid.
- Every place where the feature stands on a flat face (both ends of a through hole, the floor and wall under a rib) is on a flat face that looks the same way.

If no copy fits, the step fails and the body is not changed.

### What is refused

The body is first healed without the picked faces, the way [Defeature](topic:defeature) does it. Faces that Defeature cannot remove cannot be repeated, and the step gives the same reason, for example a hole that does not start on a flat face.

The default solid engine builds this step. With the Exact Solids add-on, the part is built by the default engine and the history says so.

For one more copy pulled to any place and turned, rather than a row or a ring, use [Move face with Copy](topic:move-face#copy-a-hole-or-a-pocket-to-a-new-place).

## Point pattern

A **Point pattern** puts copies of features at the points of a sketch, for holes and bosses that sit where the design says and not at an even spacing.

1. Draw a sketch with a point at every place (the {{ui:Point}} tool). Points that are part of a line or a circle do not count; tick **Also circle centers** to count the centers of the circles too (not construction circles).
2. Choose {{ui:Point pattern}} (under {{ui:More}} in the Features group of the toolbar), tick the features to copy and choose the **Sketch**.
3. The first point (the lowest point number) is where the feature already stands. Copy 1 is the feature moved to the second point, copy 2 to the third, and so on. The panel says how many places the sketch has.

Move a point in the sketch and its copy follows. The places are kept in the order of their point numbers, not by where they lie, so a moved point stays the same copy and a skip list keeps pointing at the same copies. **Skip copies** works as for the other patterns (type, tick, or click the copy in the view); copy 1 is the first copy after the original. The sketch needs at least two points.

It works on the mesh kernel and on Exact Solids. A part with a Point pattern needs PartCraft 0.14 or later (file version 55): an older PartCraft refuses the file. A SolidWorks macro made from the part leaves a Point pattern out and says so in its report. Not checked: points on curved faces, several hundred points, and patterns of bodies (a Point pattern copies features only).

### Sizes per copy

The copies of a **Point pattern** can each have their own hole diameter, depth and similar sizes, so one pattern makes a row of different holes.

1. Select the Point pattern in the history and choose {{ui:Sizes per copy…}} in the right panel.
2. Each row is a copy, by its copy number. The original is not in the table; change it in the feature itself.
3. Type a number, a parameter name or a formula in the boxes you want to change, and choose {{ui:Apply}}. A blank box keeps the original's size, also after you change the original.

The columns come from the features the pattern copies: a Hole's diameter, depth (when it is not **Through all**), and counterbore or countersink sizes (a tapped hole has no diameter column); an extrude's depth (Blind and Mid plane); a revolve's angle. A Hole with several points in its sketch uses one row for all the holes of that copy.

To paste from a spreadsheet, copy a block of cells and paste it into the box where the block should start. A heading line is left out, and so is a first column that counts the copies. {{ui:Clear all}} empties the table.

A copy that cannot be built is named by its number, and the pattern reports the error until you change the row: no copy is left out without saying so. A skipped copy keeps its row. Rows past the last point of the sketch are kept, and come back when you add points. If a change to the original stops a column applying (a hole set to **Through all** has no depth), the pattern warns, and the next {{ui:Apply}} removes the stored value.

It works on the mesh kernel and on Exact Solids; where Exact Solids cannot build a rebuilt feature, the pattern says so. A part with sizes per copy needs PartCraft 0.15 or later (file version 105): an older PartCraft refuses the file instead of building equal copies. Undo brings back the previous table.

## Mirror

1. Select the feature to mirror in the history, or select nothing to mirror **the whole body as built so far**.
2. Choose {{ui:Mirror}}. It mirrors across the **Right plane**.

To mirror the whole body across a face of the part instead, click that flat face first, then choose {{ui:Mirror}}. (Clicking a face clears the history selection, so this always mirrors the whole body.)

Settings in the right panel:

- **Mirror**: **Features** (tick the features to copy), **Body** (the whole body as built so far) or **Faces** (see [Mirror picked faces](topic:patterns-mirror#mirror-picked-faces)).
- **Mirror plane**: Front plane, Top plane, Right plane, the face it uses now ("A face of Extrude1" or "A fixed plane"), or "The face picked now". To mirror chosen features across a face: select the Mirror in the history, click the face in the view, and choose "The face picked now".

Mirroring the whole body across a face doubles the part, for example a half bracket into a full one.

## Mirror picked faces

{{ui:Mirror}} can copy faces of the solid across a plane inside the same body: a hole, a counterbore, a pocket, a boss or a rib. It works on an opened STEP solid with no history and on a part you built yourself.

1. Choose {{ui:Mirror}}, then set **Mirror** to **Faces** in the right panel.
2. Click a face of the thing to mirror, for example the wall or floor of a hole. **Whole feature** is on, so one face takes the whole hole, pocket, boss or rib. With it off, click every face of it.
3. Choose the **Mirror plane** in its field, or press **Pick the plane** and click a flat face or a reference plane. While that button is lit, a click sets the plane and never adds a face.
4. The mirrored shape is drawn see-through where it will go: green for material that is added, red for material that is cut away. It follows the faces and the plane.
5. Press **OK**. The mirror is one step in the history. Select it later to change the faces or the plane.

### Example: a second counterbored hole

Open a STEP block that has one counterbored hole off its middle. Mirror, **Faces**, click the counterbore floor, keep the **Right plane** through the middle of the block and press **OK**. The block has two counterbored holes at equal distances from the plane.

### What is refused

The step says why and leaves the body as it was: the mirrored shape misses the body, lands only partly on it, does not stand on faces the way the original does, or the plane passes through the picked shape so that the copy would lie over the original. Faces that [Defeature](topic:defeature) cannot remove cannot be mirrored.

The default solid engine builds this step. With the Exact Solids add-on, the part is built by the default engine and the panel and the history say so.

## Fill an outline with cells

To repeat a hole across a whole area (a vent, a grille, lightening), use {{ui:Cell grid}} instead of a pattern of one hole: it fills an outline with cells, keeps them inside a margin, and cuts them in one step. See [Cell grid](topic:cell-grid).

## Messages

- "Build a feature to copy first." or "Build a solid first." There is nothing solid to copy yet.
- "Choose the features to copy." Every **Features to copy** box is cleared.
- "Extrude2 has no solid to copy." That feature failed or is suppressed.
- "Fillet1 changes the body's edges or walls; it cannot be copied. Copy the features that make solids (extrudes, revolves, holes, imports)." Fillets, chamfers and shells cannot be patterned or mirrored; pattern first, then fillet.
- "There is no body to mirror yet."
- "That face runs alongside the pattern direction, so the direction never reaches it. Pick a face across the direction."
- "That end is not ahead of the original in the pattern direction. Turn the direction round with Reverse, or pick another end."
- "Pick the face or plane the copies spread up to." or "Pick the corner or point the copies spread up to." **How far** is set but nothing is picked yet.
- "Spreading up to an end needs at least 2 in Count: the original and the last copy."
- "The end is 15 mm from the original, which leaves nothing after a gap of 20 mm." (with your numbers). Make the gap smaller or pick an end farther away.

:::note
A pattern cannot follow a sketch curve (use {{ui:Path pattern}}). Sketch patterns and mirrors are not built yet either: draw repeated sketch geometry by hand or with **Add by coordinates**.
:::
