---
title: Midsurface: the middle surface of a thin-walled solid
summary: Make the surface half-way through every thin wall of a part or an opened STEP solid, for an analysis mesh or a sheet part. The wall pairs are listed with a tick each, and the L, T and X joints between flat walls are named and can be saved as CSV. The solid is not changed.
section: tasks
order: 65
keywords: midsurface, mid-surface, middle surface, neutral surface, shell mesh, thin wall, sheet part, wall pairs, joints, L T X, analysis model
---

**Midsurface** makes a surface body named **Midsurface** half-way through the thin walls of the solid. It is kept with the part in the [Surfaces workspace](topic:nurbs-surfaces); the solid stays as it is.

## An example: an open box

1. Make a box 100 × 60 × 40 mm and give it 2 mm walls with **Shell**, the top face removed.
2. Choose {{ui:Midsurface}} in the Features group (the Dress group in the ribbon, under More).
3. The **Walls** tab lists five walls, each 2 mm: the floor and four sides. Pointing at a row lights its two faces.
4. The **Joints** tab lists eight L joints at 90°.
5. Press **Build**. The body has five faces: a floor 98 × 58 mm and walls 39 mm high, 17 852 mm² in all. It lies inside the walls, so the part is shown see-through while you stay in Surfaces.

## Which faces make a wall

- Two flat faces looking away from each other, material between them, whose outlines overlap.
- Two round faces (cylinders, or cones of one angle) on one axis, one facing in and one out. The rounded part of a sheet bend pairs this way and joins the flat walls on both sides.
- **Greatest thickness** is found from the part. Type your own to include thicker walls. A solid block has no walls, and the panel says so.
- A long face can belong to several walls: a floor under two ribs.
- Edge strips of a sheet pair with nothing. The line under the list counts the faces in no pair, and free-form faces, which are left out.

Untick a wall to leave it out. **All under** ticks exactly the walls up to a thickness you type.

## Where the surface lies and how walls join

**Position** 0.5 is the middle. 0 or 1 puts the surface on one face of the wall, measured from its first face.

With **Join where walls meet** on, each surface is run on, or cut back, in its own plane to the line where two walls meet: an L gets one corner line, a T ends on the other surface and an X crosses. A flat plate across the end of a round wall is joined too. Walls that cannot be worked this way are left open and listed on the Joints tab. Holes in flat walls are kept. Holes and notches in round walls are not: a round wall is made over its common length and angle.

## Joints

Each meeting of two flat walls is listed as **L** (both walls end there), **T** (one runs through) or **X** (both run through), with the angle and the two walls. Click a row to zoom to it. **Save joints as CSV** writes the list with the middle point of each joint.

## After an edit

The ticked walls are remembered by the names of their faces. When the part has changed, the body is built again the next time the Surfaces workspace is shown. If you deleted the body, it stays deleted. **Undo** in the Surfaces workspace takes a build back.
