---
title: Add sketch geometry by typing coordinates
summary: Type exact points while you draw, or in the sketch panel: absolute, relative and polar coordinates for lines, arcs, circles, ellipses, conics and splines.
section: tasks
order: 30
keywords: relative coordinates, polar coordinates, typed arc, @, coordinates, typed input, keyboard entry, numeric entry, exact position, x y, absolute coordinates, accessibility, no mouse
---

When you know the numbers, typing them is faster than clicking and dimensioning. **Add by coordinates** sits in the right panel whenever a sketch is open. It also lets you build a sketch without a pointer at all.

Coordinates are in millimeters, in the sketch's own axes: x to the right and y up as you look at the sketch, with (0, 0) at the origin (the red circle with a cross).

## How to type a point

| You type | It means |
|---|---|
| `x, y` or `#x, y` | That place, measured from the origin. A space works as well as the comma |
| `@dx, dy` | That far from the last point |
| `d<a` | A distance `d` from the origin at `a` degrees, counterclockwise from the X axis |
| `@d<a` | The same, from the last point |

Where the app's language writes 2,5, a semicolon goes between x and y (`10,5; 20`, or `@0; 2,5`), because the comma is the decimal mark there; see [Typing a decimal comma](topic:settings#typing-a-decimal-comma).

The last point is the one you typed or clicked before. In the form, each box counts from the box above it. When nothing has been typed yet, it is the end of the last line or arc.

## Type while you draw

With a drawing tool chosen, you can type a point where you would click it.

- Before the first point, type a number, `-`, `@` or `#`: a box opens at the pointer. Type the point and press {{key:Enter}}.
- After the first point, a number opens the size box (length, radius and so on). Type a comma (a semicolon where the comma is the decimal mark) or `<` in it and it is read as a point instead. Typing `@` always opens the point box.
- A point typed exactly on an existing point is joined to it.

For example, with {{ui:Line}}: type `0,0`, then `@30<0`, then `@0,20`.

## Add a shape from the panel

1. Open a sketch (see [Draw your first sketch](topic:sketch-basics)).
2. In the right panel, scroll to **Add by coordinates**.
3. Choose the shape in **Add**.
4. Fill in the boxes:

| Shape | Boxes |
|---|---|
| Line, Centerline | **From**, **To** |
| Rectangle | **Corner**, **Opposite corner** |
| Circle | **Center**, **Radius** |
| Point | **At** |
| Arc through three points | **Start**, **Through**, **End** |
| Arc from center, start and sweep | **Center**, **Start**, **Sweep angle** (a negative angle goes clockwise) |
| Arc from start, end and radius | **Start**, **End**, **Radius** |
| Tangent arc | **End**: the arc leaves the end of the last line or arc |
| Ellipse | **Center**, **End of the major axis**, **Minor radius** |
| Conic | **Start**, **Apex**, **End**, **Rho** (empty means 0.5, a parabola) |
| Spline | **Points**, separated by semicolons: `0,0; @10,5; @10<-30` |

5. Choose {{ui:Add}}, or press {{key:Enter}} in any box.

The shape appears and the status bar says where the next `@` counts from. Each addition is one undo step. A box that cannot be read is named in the status bar.

## Example: a slotted plate outline, typed

1. Open a sketch on **Front plane**.
2. **Add**: Rectangle. **Corner**: `-50, -30`. **Opposite corner**: `50, 30`. {{key:Enter}}.
3. **Add**: Circle. **Center**: `-30, 0`. **Radius**: `5`. {{key:Enter}}.
4. **Center**: `30, 0`. **Radius**: `5`. {{key:Enter}}.
5. Choose {{ui:Exit sketch}}, then {{ui:Extrude}}: a 100 × 60 plate with two 10 mm holes.

## Typed geometry is placed, not tied down

Typed coordinates put geometry in the right place, but they are **not relations**. The shapes stay blue (under defined) and could move if you drag them or change another dimension:

- a typed rectangle comes with its own corner, horizontal and vertical relations, like a drawn one, but nothing ties it to the origin;
- a typed line has no horizontal or vertical relation, even if you typed a level line;
- a typed circle's center is free.

To make the sketch fully defined, add dimensions and relations afterwards (see [Fully define a sketch](topic:relations-dimensions)). For example, select a rectangle corner and the origin and choose {{ui:• Coincident}}, or dimension the circle centers from the origin.

:::note
Without a pointer you can get this far: move to a plane row in the history with {{key:Tab}} and the arrow keys, press {{key:Enter}} to select it, press {{key:S}} to sketch, add shapes here, and reach **Edit** beside each dimension and {{ui:Exit sketch}} with {{key:Tab}}. Selecting geometry, and so adding relations or new dimensions, still needs a click or a tap in this build.
:::

## Limits

- Typed rectangles, circles and sides are not tied to the origin. Add relations or dimensions for that.
- An end typed exactly on an existing point is joined to it (when **Relations as you draw** is on in Settings). A rectangle's corners are not.
- Angles are in degrees and lengths in millimeters. Sums such as `10+5` are not read in these boxes.
