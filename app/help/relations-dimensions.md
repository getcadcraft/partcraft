---
title: Fully define a sketch with relations and dimensions
summary: Add relations from the right panel and dimensions with the Dimension tool, read the under, fully and over defined colors, and fix a sketch that is over defined.
section: tasks
order: 20
keywords: relations, constraints, dimensions, smart dimension, fully defined, under defined, over defined, degrees of freedom, fractions, mixed number, units, inches, feet, calculate, sum, coincident, horizontal, vertical, parallel, perpendicular, tangent, equal, concentric, midpoint, fix, conflict, redundant, tolerance, plus and minus, plus minus, limits, decimals
---

A sketch is **fully defined** when every point and every size is fixed by relations and dimensions. A fully defined sketch changes only when you change a number, so the part behaves predictably when you edit it later. PartCraft does not force you to fully define a sketch, but it always shows how close you are.

## Read the sketch state

The state shows in three places: the chip at the top left of the view, the message at the top of the right panel, and the flag in the history.

| State | Chip | Geometry color | What it means |
|---|---|---|---|
| Under defined | "Under defined · 3 degrees of freedom" | Blue | Some geometry can still move. Drag blue geometry to see which way |
| Fully defined | "Fully defined" | Ink (black on Paper, light on Model) | Every point and size is fixed |
| Over defined | "Over defined" | Red on the relations involved | Some relations contradict each other, or one is already implied by others |

Construction geometry is gray and dashed whatever its state. Selected items are orange. A "degree of freedom" is one way something can still move: a free point has two (left-right and up-down), a free circle has three (its center and its radius).

The legend under the message in the right panel repeats the colors.

## Fully define in one step

In the lab. For an outline you imported or sketched roughly, {{ui:Fully define}} lists what the sketch still needs, and adds it only when you accept. In the classic layout it is under {{ui:More}} in the sketch toolbar; in every layout, finishing a sketch that can still move offers it (see below). To try it on a small plate, see [Fully define a plate sketch in one step](topic:fully-define).

1. Open the sketch and choose {{ui:Fully define}}. To measure positions from a particular point, select that point first.
2. Read the lists. **Relations** are the ones the geometry already shows: ends that meet, points on curves, horizontal, vertical, tangent, concentric, collinear, parallel, perpendicular, equal lengths and equal radii. **Dimensions** are for what could still move: where the anchor point is from the origin, then diameters, radii, lengths and horizontal or vertical distances, each with the size it has now (a distance of nothing is added as Horizontal or Vertical).
3. Untick what you do not want. An unticked relation is replaced by other items where needed; an unticked dimension is simply left out. The line at the top shows the degrees of freedom now and after, and names what stays free.
4. Choose {{ui:Accept}}. Everything is added as one undo step ({{key:Mod+Z}} takes it all away).

Nothing moves unless you tick **Straighten**, which also lists relations that are only nearly true (a line half a degree off level, two lengths 0.5 % apart) and says how far the geometry will move. The tolerances (0.5 degrees, 0.5 % or 0.01 mm of length, 0.01 mm between points) can be changed in the same window. Straighten is not offered for sketches of more than 300 curves. A sketch of more than 2000 curves gets only coincident, horizontal, vertical and tangent relations, with no dimensions.

When you finish a sketch that can still move, a small offer appears at the bottom of the view: choose **Fully define** to open the list, or close it. Switch the offer off in [Settings](topic:settings). 3D sketches are not covered.

## Add a dimension

1. Press {{key:D}} or choose {{ui:Dimension}}.
2. Click what to measure:
   - **one line**: its length;
   - **one circle**: its diameter; **one arc**: its radius;
   - **two points** (an end point, a center, a loose point or the origin): the distance between them;
   - **a point and a line**: the distance from the point to the line;
   - **two parallel lines**: the distance between them; **two lines at an angle**: the angle between them;
   - **a circle or arc with a point, a line or another circle** (in the lab): the distance to its near or far edge, see Distances to the edge of a circle below.
3. After one item, the status bar says "Click a second item, or click where the dimension goes." Click a second item, or click in empty space where you want the number.
4. A number box opens with the current value. Type the size and press {{key:Enter}}. {{key:Esc}} keeps the measured value.

**Where you place the number decides the kind** for a slanted line or two points: place it above or below to get a horizontal distance, to the left or right to get a vertical distance, and elsewhere for the true (aligned) distance.

The box takes a number, a sum, a fraction or a length with a unit, and sets the dimension to the result when you press {{key:Enter}}. To link a size to a variable or formula, start it with `=`. Angles are 0 to 180 degrees.

### What a size box reads

Sums, fractions and units in size boxes are in the lab.

| You type | You get |
|---|---|
| `25`, `12.5`, `1e3` | millimeters, or degrees in an angle box |
| `20+5`, `(30-4)/2`, `25.4*2` | 25, 13, 50.8 |
| `3/4`, `1 1/2` | 0.75, 1.5 |
| `3 cm`, `2m` | 30, 2000 |
| `1/4in`, `1 1/2in`, `2"` | 6.35, 38.1, 50.8 |
| `1' 6"`, `1ft 6in` | 457.2 |
| `1in + 2mm` | 27.4 |
| `90/2`, `45 deg` in an angle box | 45 |

- A whole number, a space and a fraction is a mixed number: `1 1/2` is one and a half. With a minus sign it is a subtraction: `1-1/2` is 0.5, and `1'-6"` is one foot **less** six inches.
- The units are `mm`, `cm`, `m`, `in` or `"`, and `ft` or `'`. A number without a unit is millimeters. A unit under a fraction belongs to the whole fraction.
- Angle boxes take `°` or `deg`. Count boxes, such as the number of copies, take whole results only: `2+2` is accepted, `5/2` is not.
- A point always works as the decimal mark. Where the app's language writes 2,5, you can type a single number with a comma as well; in a sum or a formula, write decimals with a point. See [Typing a decimal comma](topic:settings#typing-a-decimal-comma). A leading `⌀`, `Ø` or `R` is ignored. A diameter is written with the sign Ø, and the value box of a diameter shows it in front of the number.
- If the text cannot be read, the box in the sketch stays open and says why under it; {{key:Esc}} keeps the old value. Clicking elsewhere also keeps the old value.
- The boxes for feature sizes in the right panel, the value typed in the history, the value boxes of the sketch tools and [sizes typed while you draw](topic:sketch-basics) read text the same way. A feature box shows the result afterwards (millimeters for a length); what you typed is not kept. If it cannot read the text, it keeps the old value and the status bar says why.
- Coordinate entry and the parameter table do not work out sums in the box as these do. They, and the assembly's move and turn boxes, read a decimal comma as above.

To change a dimension later, double-click its number in the sketch, or choose **Edit** beside it in the list in the right panel. While that box is open, click another dimension to make this one follow it ([Click a dimension to use its size](topic:parameters#click-a-dimension-to-use-its-size), in the lab).

:::tip
You can also select geometry first (Select tool) and choose a dimension button in the right panel: {{ui:Distance}}, {{ui:Horizontal distance}}, {{ui:Vertical distance}}, {{ui:Radius}}, {{ui:Diameter}}, {{ui:Arc length}} or {{ui:Angle}}. Only the ones that fit the selection are shown. This is the way to give a circle a radius instead of a diameter, and to hold an arc to a length along the curve.
:::

## Keep a size with the padlock

With the Select tool, click what you want to keep. Its present size shows beside it as a light, dashed label with an open padlock:

- one line: its length
- one circle: its diameter; one arc: its radius; one ellipse: both half axes
- two lines (hold {{key:Shift}} for the second): the angle between them, or the distance when they are parallel
- two points, or a point and a line: the distance

**Click the open padlock** to keep the size as it is. It becomes a driving dimension at the measured value, with nothing typed, and its padlock closes. If other relations already fix that size, nothing is added and the status line says so.

**Click the closed padlock** to free the size again: the dimension is removed. If it is set by a formula, carries a tolerance or belongs to an offset, you are asked first. Each click is one undo step.

**Click the number** of a light label to add the dimension and type a new value at once. A reference dimension (in brackets) shows an open padlock: a click makes it a driving dimension.

The light labels are only on the screen: they are not printed or exported. The same sizes are also buttons in the Properties panel, which you can reach with the keyboard. Designer is responsible for confirming values.

## A tolerance on a sketch dimension

Double click a dimension. Under the value box is **Tolerance**, set to **None**. Accepting a dimension needs nothing here.

- **Plus and minus**: two boxes, the amount the size may be over and under. 40 with +0.1 and -0.05 reads `40 +0.1 −0.05`.
- **Limits**: the upper and the lower limit, typed as sizes. 40 with 40.1 and 39.9 reads `40 max 40.1 min 39.9`. An upper limit below the lower one is refused.
- **Decimals**: how many decimals the figure has. It is offered once a tolerance is chosen.

Press {{key:Enter}} or click elsewhere to accept; {{key:Esc}} drops the change. The tolerance is one undo step, together with the value if you changed both. A diameter, a radius and an angle (in degrees) take a tolerance the same way. On a reference dimension, double click shows the tolerance boxes alone.

The geometry stays at the nominal size: the tolerance changes no shape, no solve and no export of the solid. A new value, a configuration or a linked value keeps the tolerance, and so do a copy of the sketch and a sketch block. **Dimensions from the part** on a drawing shows it, see [Dimensions on a drawing](topic:drawing-dimensions). If you type an equation and change the tolerance in the same box, they are two undo steps.

In the Code view a dimension line carries it in square brackets, for example `[plus 0.1; minus -0.05]`, `[upper 40.1; lower 39.9]` or `[decimals 2]`.

Not built: fit classes (such as H7), and a tolerance on an extrude depth or a fillet radius.

## Distances to the edge of a circle

Distances to a circle's edge are in the lab.

A hole that must leave 5 mm of material to the side of a plate, or a slot whose length is known over its two round ends, can be dimensioned to the rim itself. The rim stays where the number says when the diameter changes.

1. Press {{key:D}}. Click the line, point or other circle, then the circle. **Where you click the circle decides the edge:** the half toward the other item is the **near edge**, the other half the **far edge**. Clicking the two in the other order works the same way.
2. Click where the number goes, type the size and press {{key:Enter}}.

For example: click a plate's left side, then a 20 mm circle on its left half, and type 5. The rim is 5 from the side and the center 15. Make the diameter 30 and the rim is still 5 away, with the center at 20.

- **Change the edge later:** select the dimension. Under **Measure … to** in the right panel choose {{ui:Center}}, {{ui:Near edge}} or {{ui:Far edge}}. Nothing moves; the dimension takes the number it now measures (5 near becomes 35 far). With two circles there is one row of buttons for each. A dimension that an equation sets cannot change its edge until the equation is removed.
- **To the center:** click the circle's center point, or choose {{ui:Center}} afterward.
- **Level or upright:** place the number above or below for a horizontal distance, to the side for a vertical one, as for two points; or select the two items and choose {{ui:Horizontal distance}} or {{ui:Vertical distance}} in the panel, then the edge. The edge is then the circle's leftmost, rightmost, top or bottom point.
- A dimension chosen in the right panel starts at the centers; choose the edge afterward.
- **Arcs** are measured as their full circle, so the edge may lie beyond the drawn part of the arc.
- The dimension keeps the side it was made on. If you make it with the rim already past the other item (a point inside the circle, a circle crossing a line), it stays that way round. A typed size must be more than zero.
- A level or upright dimension is left out when the sketch is turned, as for two points.
- Ellipses, splines and conics have no near or far edge yet.

## Add a relation

Relations are added from the right panel, not with a tool.

1. Press {{key:S}} for Select.
2. Click one item, then {{key:Shift}}+click a second one if the relation needs two. The origin can be selected too.
3. The right panel says "Selected: line l3, point p1" and shows a button for each relation that fits, such as {{ui:∥ Parallel}} or {{ui:• Coincident}}.
4. Choose the button. The sketch solves at once.

If no relation fits, the panel says "No relation fits this selection. Select one or two items (Shift+click adds)."

The full list of relations, what each one needs and what it does is in [Sketch relations and dimensions](topic:sketch-relations).

Relations show in the sketch as small symbols next to the geometry (H, V, ∥, ⊥, T, =, ◎, M, ⚓). Coincident dots are hidden unless the geometry is selected or the relation is in trouble. Click a symbol to select the relation.

## A worked example: an L-shaped bracket profile

1. Sketch on **Front plane**. With the Line tool, start on the origin and click six corners of an L, finishing on the origin again. The chain ends by itself when you click the first point.
2. Lines drawn close to horizontal or vertical already have H and V relations, except the last one: a line that ends on an existing point gets no automatic relation. Press {{key:S}}, click that last line and choose {{ui:V Vertical}} in the right panel. The chip says "Under defined · 4 degrees of freedom".
3. Press {{key:D}}. Click the bottom line, click below it, type `80`, {{key:Enter}}.
4. Click the left line, click left of it, type `60`, {{key:Enter}}.
5. Dimension the top short line `20` and the inner vertical line `45` the same way.
6. The chip now says **Fully defined** and the whole L turns to ink.

## Fix an over defined sketch

When a new relation or dimension contradicts the others, PartCraft does not move anything. The geometry stays exactly as it was, the relations involved turn red, and the status bar names them:

- "Over defined: Horizontal, Distance 40 cannot all be met. Undo, or delete one of them." The relations conflict.
- "Over defined: Parallel is already implied. Delete it." The relation adds nothing: the others already force it. (A rectangle's sides are already parallel, for example.)

To fix it:

1. Press {{key:Mod+Z}} to undo the last change, or
2. Find the red item in the **Relations and dimensions** list in the right panel (a group that holds it is open and red) and choose **Delete** beside it. You can also click its symbol or number in the sketch and press {{key:Delete}}.

:::note
A dimension that would only report a size the other relations already fix is added as a **reference** dimension: its number is in brackets, it holds nothing and it follows the geometry. See [Sketch relations and dimensions](topic:sketch-relations).
:::

An over defined sketch with a real conflict makes the feature that uses it fail ("Over defined: 1 relation cannot all be met."), and the history marks it **⚠ error**. A sketch that is only redundant still builds, with a ⚠ warning.

## Drag to find what is free

In Select, drag any blue point or line. The solver moves it as little as possible while keeping every relation. If a drag would break a relation, the geometry snaps back. This is the quickest way to see which dimension is still missing.

## The relations list

With nothing selected, the right panel lists **Relations and dimensions**. Each row has:

- **Edit** (dimensions only): opens the number box;
- **Select**: selects it in the sketch;
- **Delete**: removes it.

Relations of one kind that appear more than once share one row, such as "Coincident × 5" for a rectangle tied to the origin. Click the row to open it: each relation is listed by what it ties ("point p2, point p4") with its own **Select** and **Delete**. The row itself has:

- **Select**: selects all of them in the sketch;
- **Delete all**: removes all of them in one step ({{key:Mod+Z}} brings them back).

A group that holds an over defined relation opens by itself, with its name in red. Dimensions are always listed one per row, with their values.

With geometry selected, the list shows only the **Relations on the selection**.
