---
title: Ready shapes: box, cylinder, cone, sphere, torus, tube, pyramid, wedge and ellipsoid
summary: Start a part, or add to one, with a box, cylinder, cone, sphere, torus, tube, pyramid, wedge or ellipsoid that you size by typing numbers. No sketch first. Choose the shape and click a corner, edge middle or center of a face, or any point on it, then Add, Cut or Intersect.
section: tasks
order: 63
keywords: square tube, hex bar, hexagon, octagon, solid bar, across flats, hollow section, place, snap, dots, marks, corner, midpoint, center of face, hole center, box, cube, block, cylinder, cone, sphere, ball, torus, ring, donut, tube, pipe, spacer, hollow cylinder, pyramid, frustum, wedge, prop, ellipsoid, egg, primitive, primitives, ready shapes, solid shapes, no sketch, without a sketch, start a part, blank, stock, size, diameter, height, parameters, equations
---

A **ready shape** is a feature in the history, like Extrude or Hole, that makes a solid from numbers instead of from a sketch. Use one to start a part (a block of stock), to add a boss, or to cut a pocket or a ball-ended dent. Because it is a feature you can edit it, suppress it, move it, delete it and Undo each change, and later features (a Fillet on a box edge, a sketch on its top face) keep working when you change its size.

## Worked example: a block with a post

You can repeat this in the lab build in a few minutes. Start a new part and choose no sketch tool: the numbers do the work.

### Put in a box

1. Open **More** in the Features group and choose {{ui:Box}} under Ready shapes.
2. A box 40 by 30 by 20 stands on the top plane, centered on the origin. Its volume, 24,000 mm3, is shown in the panel, and it is the exact value (a box has only flat faces), although the box itself is built by the mesh kernel, not the exact kernel.

### Stand a cylinder on it

3. Click the top face of the box, then choose {{ui:Cylinder}} from the same menu. The cylinder stands on that face at the point you clicked, and **Placed on** says so.
4. Leave Operation on **Boss (add material)**: the cylinder joins the box as one body.

### Change a size

5. In **Height**, type 45 and press Enter. The part rebuilds, and the drag arrow on the cylinder's end moves with it.
6. Select Box1 in the history and change its Length to 50: the cylinder stays on the top face. Press Undo to go back one step.

## Make one

1. Open **More** in the Features group (in the ribbon: the Ready shapes group) and choose {{ui:Box}}, {{ui:Cylinder}}, {{ui:Cone}}, {{ui:Sphere}}, {{ui:Torus}}, {{ui:Tube}}, {{ui:Pyramid}}, {{ui:Wedge}} or {{ui:Ellipsoid}}.
2. In a part with nothing in it yet, it lands on the **top plane** at the origin. In a part that already has a solid it waits for you to click where it goes (see below). Either way it starts with default sizes (a box 40 by 30 by 20, a cylinder 20 across and 30 high, a cone from 20 to 10 across and 15 high, a sphere 10 across, a torus 30 / 6, a tube 20 across with a 2 wall and 30 high, a four-sided pyramid 30 across the corners and 25 high, a wedge 40 by 30 and 20 high with a top 10 long, an ellipsoid 40 by 20 by 10).
3. Change the sizes in the panel on the right. Every size takes a number, a parameter or an equation: see [Equations and parameters](topic:equations-two-way).

You can also click a **flat face** in the view first, then choose the shape: it stands on that face at once, at the point you clicked. You can change the plane afterwards in **Placed on** (the base planes, a reference plane, the face it is on, or a face you have picked since), and move the point with **Position across** and **Position along**, measured on that plane from its origin.

## Choose the shape first and click a mark

When the part has a solid and no face is picked, choosing a ready shape does not add it yet. An outline of the shape, at its default sizes, follows the pointer. The flat face under the pointer is tinted and shows dots at:

- each corner,
- the middle of each straight edge and of each arc,
- the center of each round hole, round boss or rounded corner on that face,
- the center of the face (on a face with a notch or a hole, this center of its area can fall in the gap).

Move near a dot: it grows, and the status line names it. Click, and the shape goes exactly there. Click anywhere else on a flat face to put it at that point, or off the part to put it on the top plane under the pointer. The panel then shows the new feature with **Placed on** and its position, ready for your sizes.

- Hold **Alt** to hide the dots and place the shape where the pointer is. Some desktops use Alt with a click to move windows; there, turn that off or click away from the dots.
- Press **Enter** to put the shape at the origin of the top plane.
- Press **Esc**, or start another tool, to leave without adding anything.

Ready shapes stand on flat faces: a curved face is not tinted and a click on it adds nothing. A face of an imported mesh that has no face names shows no dots; a click on a flat one still places the shape there.

## What each shape needs

| Shape | Sizes | Where it sits |
|---|---|---|
| Box | Length, Width, Height; **Centered on the point** (off: its corner is on the point) | Stands on the plane and rises from it |
| Cylinder | Diameter, Height | Stands on the plane and rises from it |
| Cone | Base diameter, Top diameter (0 makes a point), Height | Base on the plane, rising to the top |
| Sphere | Diameter | Its center is on the point |
| Torus | Major diameter (across the middle of the tube), Minor diameter (the tube) | Centered on the point, lying flat on the plane |
| Tube | **Outside** and **Inside** profiles (see below); Outside diameter or Across flats; Wall thickness (at least 0.4 mm) or an inside size; Height | Stands on the plane and rises from it |
| Pyramid | **Base**: a regular polygon (Sides 3 to 12, Diameter across corners) or a rectangle (Length, Width); Height; **Top** as a share of the base (0 is a point, 0.5 a flat top half the size) | Base on the plane, centered on the point |
| Wedge | Length, Width, Height, Top length, Top width (Top length from 0 to Length, Top width from 0 to Width; one of them 0 makes a ridge; both 0 is refused, so use Pyramid for a point) | Base on the plane, centered on the point, the top centered over it |
| Ellipsoid | Size across, Size along, Height | Its center is on the point |

A size that does not make the shape (a tube wall of half the diameter or more or under 0.4 mm, an inside as large as the outside, a wedge top larger than its base) is refused with a line saying why, and the part keeps the size it had. A size driven by an equation to such a value shows the same words on the feature until the equation gives a size that works.

**Turn (degrees)** turns the shape about the plane's normal. **Reverse direction** puts a box, cylinder, cone, tube, pyramid or wedge on the other side of the plane.

## Add, Cut, Intersect, New body

The **Operation** list works as it does for Extrude. **Add** joins the shape to the part, **Cut** removes it (a cut goes into the part from the plane, so a cylinder cut on a top face makes a pocket), **Intersect** keeps only what both share. **New body** makes a separate body; the mesh kernel keeps a part as one solid, so a new body works only as the first body of a part, and says so otherwise ([What is not built yet](topic:not-built-yet)).

## Pull the height

Select a box, cylinder, cone, tube, pyramid, wedge or ellipsoid in the history: an arrow stands on its end. Drag it, or type a number in the box beside it, to change the height. The drag is one Undo step. A height driven by an equation has no arrow: change the equation.

## A tube with flats, or a solid bar

A Tube has an **Outside** and an **Inside**. **Outside** is Round, Square, Hexagon or Octagon. A round one is sized by its diameter; the others by **Across flats**, the distance between two opposite flats, which is what bar and tube stock is sold by. A square also takes a **Corner radius** (0 leaves sharp corners, half the size at most).

**Inside** is one of:

- **Same as outside**: the wall is the same all round, set by **Wall thickness**. In a square with rounded corners the inside corners follow at the same center.
- **Round, Square, Hexagon** or **Octagon**: its own profile, sized by **Inside diameter** or **Inside across flats**. The panel shows the **thinnest wall** it leaves. If an inside size no longer fits after you change a profile, it is made smaller so that it fits, and the status line says to what.
- **None (solid bar)**: no hole.

A wall under 0.4 mm, or an inside as large as the outside, is refused with a line saying why. A round tube saved by an earlier version with a thinner wall still builds.

For example: choose **More**, then {{ui:Tube}}, set Outside to Square, Across flats 20, Corner radius 2, then Inside to Round with an inside diameter of 14, for a square tube with a round bore. Change Inside to Hexagon and type 12 across the flats. Set Inside to None for a solid bar.

The inside is not turned against the outside: a flat of each faces the same way. A hexagon has its flats toward the top and bottom of **Position along**; use **Turn (degrees)** to turn the whole tube. **Angle kept** cuts a flat-sided tube by angle as it does a round one, and its volume is worked out for the part that is kept.

## A box as a frame

Tick **Open frame** on a box to keep only its twelve edge bars: you see through the box in all three directions. **Bar thickness** is the width of the bars; it must be below half the smallest size of the box, and a bar that is too thick is refused with a line saying so. The three **Open along X / Y / Z** switches are on by default: switch one off and that pair of sides stays closed as plates as thick as the bar. **Corner radius** rounds the four upright corners of the box (0 = square); on a frame the openings follow the rounding, so the upright bars are rounded too. A radius works on a plain box as well, up to half the length or width.

## Part of a turn

A cylinder, cone, tube and torus keep only part of a full turn when **Angle kept** is below 360: 90 is a quarter slice, 180 a half. **Angle where it starts** says where the slice begins (measured about the axis from the shape's own first direction, counter-clockwise). The slice is closed by two flat faces through the axis (a tube: the section of its wall), named `cut0` and `cut1`, so later features can use them. Its volume is the whole volume times the angle over 360. Both values can be a parameter or an equation. A slice used as a Cut into a plate cuts the slice.

## A hollow torus

**Wall** on a torus makes it hollow, like a pipe ring: 0 is solid; otherwise the wall must be thinner than half the minor diameter. A whole torus with a wall has a closed void inside (it holds no air to measure: the volume is the shell). With **Angle kept** below 360 the ring is open at both ends, so it is a pipe elbow. **Tube angle kept** keeps only part of the tube's own circle, closed across by a flat face; with a **Wall** as well it is a gutter of that wall. **Tube angle where it starts** turns which part of the circle is kept (0 starts on the outer side and goes round counter-clockwise, so 180 kept from -90 is the outer half).

These options are built by the mesh kernel like the other round shapes; the same options for the sphere, pyramid, wedge and ellipsoid are listed in [What is not built yet](topic:not-built-yet).

## Names, faces and accuracy

A ready shape names its faces so later features can use them: a box has `start` (the face on the plane), `end` (the far face) and four sides `x0`, `x1`, `y0`, `y1`; a cylinder and a cone have `start`, `end` and `side`; a sphere, a torus and an ellipsoid have `side`; a tube has `start`, `end`, `side` (outside) and `inner` (the bore), and a flat-sided one `side:s0`, `side:s1` and so on, `inner:s0` and so on inside (rounded corners: `side:c0` and so on); a pyramid has `start`, `end` when its top is flat, and sides `s0`, `s1` and so on (a rectangle base: `x0`, `x1`, `y0`, `y1`); a wedge has `start`, `end` when its top is a face, and `x0`, `x1`, `y0`, `y1`. Click the top of a box and choose {{ui:Cylinder}}: the cylinder is on that face, and stays on it when the box changes.

Round shapes are built from flat facets, as every curve in the mesh kernel is: **Curves** in the part settings is the number of facets round a full turn (64 by default). The volume of a cylinder, cone, sphere or torus is therefore a little under the exact value (a cylinder at 64 facets: 0.16 % under; a sphere about 0.6 %; a torus 30 / 6 about 0.8 %). The panel shows the exact volume. Raise Curves for a finer shape. A box, a pyramid and a wedge have only flat faces, so their volume is exact (they are still built by the mesh kernel); a tube is 0.16 % under at 64 facets and an ellipsoid about 0.6 %.

## Exact Solids and files

With the Exact Solids add-on on, a whole Tube (of any profile, or a solid bar) is built as an exact body. A part with any other ready shape, or with a Tube cut to an angle, is built by the mesh kernel as a whole, and the status chip says so; it is never called exact. A part with a ready shape saves as file version 8, or 17 with a tube, pyramid, wedge or ellipsoid, or 41 with a frame, rounded box corners, a slice by angle or a hollow torus, or 70 with a tube of another profile or a solid bar (these options are written only when used, and whole values, 360 and 0, do not count): older PartCraft versions refuse it rather than leave the shape out or build it whole.

STEP export writes the flat and round faces of a tube, pyramid and wedge as exact surfaces. An ellipsoid is written as facets (one with all three sizes equal is a sphere, and is written as one).

Not built: a shape placed on a curved face. A dome on a flat face is its own feature: see [Dome](topic:dome).
