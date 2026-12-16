---
title: Draw a curve on a surface
summary: Draw a closed curve on a curved surface, drag its points, offset it along the surface and cut a hole with it (0.15, in the lab).
section: tasks
order: 95
keywords: match curvature, G2, curvature continuous, curve on surface, draw on surface, draw on a face, sketch on curved face, spline on surface, offset along surface, offset curve on surface, cut a hole in a surface, trim by a curve, surfaces
---

In this tutorial you make a wavy surface, draw a closed curve on it, move one of its points, make a second curve 5 mm inside it and cut that shape out of the surface. The tools are in the **Surfaces** workspace of PartCraft, in the lab (0.15).

## Make a surface to draw on

1. Start a new part and open the **Surfaces** workspace: in the ribbon layout choose the **Studies** tab, then **Surfaces workspace**; in the classic layout choose **Surfaces** in the **Workspace** box. The commands are in the Surfaces panel.
2. Start **Curve through points**, type the points of the first curve (below), one on each line, and press **Make**.
3. Start **Curve through points** again, type the points of the second curve and press **Make**.
4. Start **Loft**, pick the two curves and press **Make**. A surface spans them.

First curve:

```
-40, 0, -30
-10, 14, -30
15, -4, -30
40, 6, -30
```

Second curve:

```
-40, 8, 30
-10, -2, 30
15, 16, 30
40, 0, 30
```

## Draw the curve

1. Turn the view so you look down on the surface.
2. Under **Curves on a surface**, start **Curve on surface**.
3. Click four places on the surface, going round its middle. The orange line shows the curve on the surface as you go.
4. Click the first point again. The curve closes.
5. Press **Make**. The status line gives the length of the curve and how far it is from the surface.

## Move a point

1. With no command running, the points of the curve show as orange dots.
2. Drag one of them. It slides along the surface and the curve is rebuilt. **Undo** in the panel puts it back.

## Offset the curve

1. Start **Offset along surface** and pick your curve. Its surface comes with it.
2. Type **-5** in **Distance (mm)** and press **Make**. The new curve is 5 mm from the first, measured along the surface.
3. The new curve should lie inside the first one. The side depends on the direction you clicked in: if it lies outside, press **Undo** and use **5**. If the offset is refused because it would run off the surface, use **5** as well.

## Cut the hole

1. Start **Trim by a curve**, pick the surface and then the inner curve.
2. Tick **Cut a hole**.
3. Press **Make**. The shape inside the inner curve is cut out, and the first curve runs round it as a rim.

## Good to know

- You can also draw on a face of the part. A flat or round face is added to the panel as a surface, together with the curve, and it does not follow later changes of the part.
- **Start at** and **End at** make an open curve begin or finish exactly at an end of another curve. Pick the end there, then under **Start match** or **End match** choose **Position**, **Position and tangent** or **Position, tangent and curvature**. With the third the two curves also bend the same at the joint (within 1 %), and the status line gives the measured curvature. It is refused, with the reason, when the other curve bends out of the surface in a way a curve on the surface cannot.
- A curve is not drawn across the seam of a closed surface or through a pole. You are told why, and nothing is added.
- The curve is kept in the part file, with its points.
- All the curve and surface commands: [Freeform surfaces](topic:nurbs-surfaces).
