---
title: Ready shapes: box, cylinder, cone, sphere and torus
summary: Start a part, or add to one, with a box, cylinder, cone, sphere or torus that you size by typing numbers. No sketch first. Put it on a plane or on a flat face, at a point you click, then Add, Cut or Intersect.
section: tasks
order: 63
keywords: box, cube, block, cylinder, cone, sphere, ball, torus, ring, donut, primitive, primitives, ready shapes, solid shapes, no sketch, without a sketch, start a part, blank, stock, size, diameter, height, parameters, equations
---

A **ready shape** is a feature in the history, like Extrude or Hole, that makes a solid from numbers instead of from a sketch. Use one to start a part (a block of stock), to add a boss, or to cut a pocket or a ball-ended dent. Because it is a feature you can edit it, suppress it, move it, delete it and Undo each change, and later features (a Fillet on a box edge, a sketch on its top face) keep working when you change its size.

## Worked example: a block with a post

You can repeat this in the lab build in a few minutes. Start a new part and choose no sketch tool: the numbers do the work.

### Put in a box

1. Open **More** in the Features group and choose {{ui:Box}} under Ready shapes.
2. A box 40 by 30 by 20 stands on the top plane, centered on the origin. Its volume, 24,000 mm3, is shown in the panel; a box is exact.

### Stand a cylinder on it

3. Click the top face of the box, then choose {{ui:Cylinder}} from the same menu. The cylinder stands on that face at the point you clicked, and **Placed on** says so.
4. Leave Operation on **Boss (add material)**: the cylinder joins the box as one body.

### Change a size

5. In **Height**, type 45 and press Enter. The part rebuilds, and the drag arrow on the cylinder's end moves with it.
6. Select Box1 in the history and change its Length to 50: the cylinder stays on the top face. Press Undo to go back one step.

## Make one

1. Open **More** in the Features group (in the ribbon: the Ready shapes group) and choose {{ui:Box}}, {{ui:Cylinder}}, {{ui:Cone}}, {{ui:Sphere}} or {{ui:Torus}}.
2. It lands on the **top plane** at the origin with default sizes (a box 40 by 30 by 20, a cylinder 20 across and 30 high, a cone from 20 to 10 across and 15 high, a sphere 10 across, a torus 30 / 6).
3. Change the sizes in the panel on the right. Every size takes a number, a parameter or an equation: see [Equations and parameters](topic:equations-two-way).

To put a shape on a face of the part, click a **flat face** in the view first, then choose the shape: it stands on that face, at the point you clicked. You can change the plane afterwards in **Placed on** (the base planes, a reference plane, the face it is on, or a face you have picked since), and move the point with **Position across** and **Position along**, measured on that plane from its origin.

## What each shape needs

| Shape | Sizes | Where it sits |
|---|---|---|
| Box | Length, Width, Height; **Centered on the point** (off: its corner is on the point) | Stands on the plane and rises from it |
| Cylinder | Diameter, Height | Stands on the plane and rises from it |
| Cone | Base diameter, Top diameter (0 makes a point), Height | Base on the plane, rising to the top |
| Sphere | Diameter | Its center is on the point |
| Torus | Major diameter (across the middle of the tube), Minor diameter (the tube) | Centered on the point, lying flat on the plane |

**Turn (degrees)** turns the shape about the plane's normal. **Reverse direction** puts a box, cylinder or cone on the other side of the plane.

## Add, Cut, Intersect, New body

The **Operation** list works as it does for Extrude. **Add** joins the shape to the part, **Cut** removes it (a cut goes into the part from the plane, so a cylinder cut on a top face makes a pocket), **Intersect** keeps only what both share. **New body** makes a separate body; the mesh kernel keeps a part as one solid, so a new body works only as the first body of a part, and says so otherwise ([What is not built yet](topic:not-built-yet)).

## Pull the height

Select a box, cylinder or cone in the history: an arrow stands on its end. Drag it, or type a number in the box beside it, to change the height. The drag is one Undo step. A height driven by an equation has no arrow: change the equation.

## Names, faces and accuracy

A ready shape names its faces so later features can use them: a box has `start` (the face on the plane), `end` (the far face) and four sides `x0`, `x1`, `y0`, `y1`; a cylinder and a cone have `start`, `end` and `side`; a sphere and a torus have `side`. Click the top of a box and choose {{ui:Cylinder}}: the cylinder is on that face, and stays on it when the box changes.

Round shapes are built from flat facets, as every curve in the mesh kernel is: **Curves** in the part settings is the number of facets round a full turn (64 by default). The volume of a cylinder, cone, sphere or torus is therefore a little under the exact value (a cylinder at 64 facets: 0.16 % under; a sphere about 0.6 %; a torus 30 / 6 about 0.8 %). The panel shows the exact volume. Raise Curves for a finer shape. A box is exact.

## Exact Solids and files

With the Exact Solids add-on on, a part with ready shapes is built by the mesh kernel as a whole, and the status chip says so; it is never called exact. A part with a ready shape saves as file version 8: older PartCraft versions refuse it rather than leave the shape out.

Not built: a pyramid, a tube, and a shape placed on a curved face. A dome on a flat face is its own feature: see [Dome](topic:dome).
