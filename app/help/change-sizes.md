---
title: Change sizes without opening the sketch
summary: Drive a part from the numbers in the right panel: sketch dimensions, depths, counts and angles, how to plan a part so the right numbers drive it, and where parameters and equations take over.
section: tasks
order: 100
keywords: drag handles, arrows, fillet radius, hole diameter, wall thickness, parameters, driving dimensions, design intent, change size, equations, global variables, design table, configurations, resize, modify dimension
---

Every size in a PartCraft part is a number you can change later: the dimensions in its sketches and the settings of its features. You do not need to open a sketch to change its dimensions.

## Change a sketch dimension from the panel

1. Click a feature in the history, for example "Extrude1".
2. Under the extrude's own settings, **Sketch dimensions (Sketch1)** lists every dimension of its sketch: "Distance", "Diameter", "Angle (°)" and so on.
3. Type a new value in one box and press {{key:Enter}} or {{key:Tab}}.

The sketch solves with the new value, and the whole part rebuilds. Selecting the sketch itself shows the same list as **Driving dimensions**.

A radius or diameter must be more than zero, and an angle is between 0 and 180 degrees; the status bar says so if not.

To make one size follow another, click into a size box and then click the other dimension in the view ([Click a dimension to use its size](topic:parameters#click-a-dimension-to-use-its-size), in the lab).

:::tip
Which box is which? The boxes are listed in the order the dimensions were made. If you are not sure, open the sketch (double-click it), double-click the dimension on the canvas, and change it there.
:::

To keep a size just as it is, open the sketch, click the line, circle or arc and click the open padlock beside its size ([Keep a size with the padlock](topic:relations-dimensions)).

## Type the main number straight away

Select a feature in the history (or just add it) and type a number: it goes into the feature's main box, the one you change most (an Extrude's **Depth**, a Revolve's **Angle**, a Hole's **Diameter**, a pattern's **Count**, a Fillet's **Radius**, a Shell's wall). Press {{key:Enter}} to set it, or {{key:Esc}} to keep the old one. Adding an Extrude says so in the status bar: "Extrude1 added. Change its numbers on the right, or type a number now for its depth."

## Change the number in the history

Each feature's row in the history shows its main number beside its name: "Extrude1 25 mm", "Hole1 Ø6.6 thru", "Fillet1 R2", "LPattern1 4 × 20 mm". Double-click the number (or select the row and press {{key:F2}}) and a box opens right there. Type the new value and press {{key:Enter}}; {{key:Esc}} keeps the old one. It works exactly like the feature's box on the right: the same limits, `=` to type an equation such as `=width/2`, and one step to undo.

On an Extrude, a Hole or a pattern, a double-click anywhere on the row opens the box. On a Fillet, Chamfer, Shell, Draft or Thread a double-click on the name still goes to picking its edges or faces, so double-click the number itself. Sketches have no number in the row: a double-click opens the sketch.

## Drag it in the view

Select an Extrude in the history (or click it in the view, then its row) and an orange arrow stands on its end face, with the depth in a box beside it. Drag the arrow: the part follows as you drag, and letting go sets the new depth as one step ({{key:Mod+Z}} puts it back). Press {{key:Esc}} while dragging to go back to where you started. The depth moves in steps of a tenth of its size: 1 mm on a 25 mm extrude, 0.1 mm on a 3 mm one.

A Revolve gets a curved arrow at the end of its turn: drag it round the axis to change the angle, in whole degrees from 1° to 360°.

Other features get arrows for their sizes too, standing on the model, each with its own box. The arrows of a Fillet, Chamfer, Hole and Shell, and a pattern's **Count** arrow, are new (in the lab):

| Select | Arrows |
|---|---|
| Fillet | **Radius** (or **Width**, on a fillet given by width), where the first round meets the flat face beside it: drag away from the old edge for a bigger one |
| Chamfer | **Distance**, where the first bevel meets the flat face beside it: drag away from the old edge for a bigger one |
| Hole | **Diameter** on the rim of the first hole and **Depth** on its floor. A Through all hole has no depth arrow; a tapped hole has no diameter arrow (its thread size sets it) |
| Shell | **Wall**, on an inner face such as the floor |
| Draft | **Angle**, on the first drafted face |
| Split | **Offset** of the single cut from its plane, on the cut |
| Linear pattern | **Spacing** on the second copy and **Count** past the last one, on a pattern of features with a typed spacing that runs one way |
| Circular pattern | **Angle** on a part turn, and **Count**: drag round the axis, one copy at a time (a pattern of features, not of whole bodies) |

Sizes move in the same steps of a tenth of their size (a pattern's spacing in whole millimeters, an angle in whole degrees); a count moves in whole copies and stops at 2. If you drag to a size the part cannot be built with, such as a radius too big for the edge, letting go keeps the old value and the status bar says why.

Or click into the box beside an arrow, type a value (or `=` and an equation) and press {{key:Enter}}. There is no arrow on an Extrude that goes **Through all** or up to a face, or on a value an equation drives: change those on the right.

### The mouse wheel while you hold an arrow

In the lab. Press on an arrow and hold the button: the mouse wheel now changes the value by one small step instead of zooming. Roll away from you for more, towards you for less. Hold {{key:Shift}} for ten times the step and {{key:Ctrl}} for a tenth of it. The status bar names the steps while you hold the arrow, for example "Wheel: 1 mm, Shift 10 mm, Ctrl 0.1 mm."

You can move the pointer as well: the value is where the pointer puts it plus the steps you added. Letting go sets it as one step ({{key:Mod+Z}} puts it back); you do not have to move the pointer at all. {{key:Esc}} cancels the drag with the steps. A value typed into the arrow's box wins over both.

Lengths step by the round amount the drag moves in (1 mm on a 20 mm extrude), angles by 1°. To choose your own, set **Wheel step while dragging** in {{ui:Settings}}: **Length** (empty means automatic) and **Angle**. A count goes by one copy whatever key you hold, and a value stops at its smallest and largest. An arrow that a script step declares keeps to the script's own step (Shift is ten times it).

The wheel steps other drags too (in the lab). With nothing held, and no line being drawn, the wheel zooms as before.

### The wheel while you drag other things

In the lab. The same step, {{key:Shift}} for ten times and {{key:Ctrl}} for a tenth, works here. A release after it is one undo step and {{key:Esc}} puts things back. The **Length** and **Angle** settings above apply; an empty length is a round step for the size of what you drag.

- **In a sketch:** hold a point, a line, a circle's edge, a text or several picked curves. Each notch moves it one step further **along the direction you have dragged it**, or along X (to the right for up, left for down) while you have not moved the pointer. On a circle's edge a notch changes the radius. A point that relations hold does not move.
- **A line you are drawing:** after the first point, a notch makes the line one step longer or shorter toward the pointer. The tag shows the length and your next click places the line at it. No dimension is added; type a number if you want one.
- **A part in an assembly:** while you drag a jointed part, or slide a part on its planar joint, a notch moves it one step along the drag (along X while it has not moved). The joints' limits hold.
- **Move body:** while you hold its turn ring, a notch turns by the angle step. While you drag a body itself, a notch takes the distance from where you started to the next round multiple of the length step, along the direction of the drag. See [Bodies](topic:bodies).
- **A reference picture:** while you drag the chosen picture, a notch moves it a length step along the drag, makes it a length step wider or narrower at a corner grip, or turns it by the angle step at the top grip. See [Reference pictures](topic:reference-pictures).
- **Markers:** the bridge markers of a Cutter (up goes one way round the outline, down the other), the rim of a resized hole or boss (along the drag, else along its first axis), and the markers of a Deform (From and To by a length step, a twist or bend by the angle step, a taper, bulge or stretch factor by 0.1).
- **Measure:** after you pick a corner, midpoint, center or spot, a line runs from it to the pointer with its length. A notch moves the end along that line to the next round multiple of the length step (from 23.4 up: 24, 25, 26; with {{key:Shift}} 30, 40). A click or {{key:Enter}} takes that end. See [Measure](topic:measure).

With nothing picked in Measure, or with an edge or a face picked first, the wheel zooms. A trackpad swipe counts as a few notches.

## Show sizes on click

In {{ui:Settings}}, tick {{ui:Show sizes on click}} (off at the start). Then a click on a face or an edge shows the sizes of the feature that made it, without selecting it: the arrows with their boxes (an Extrude's depth, a Fillet's radius, and so on, as above) and the dimensions of its sketch as boxes standing on the sketch plane, such as the **40** and **25** of a rectangle. Properties keeps showing the face you clicked.

- Click a number, type a new one (or `=` and an equation) and press {{key:Enter}}. It goes the same way as a change in the Properties panel: the same limits, one undo step, and if the part cannot be built with it the old number comes back and the status line says why. {{key:Esc}} keeps the old number.
- A dimension in brackets is a reference dimension: it shows a size and drives nothing, so its box cannot be edited.
- When several features use one sketch, a change to its dimension moves all of them.
- A click on a line of a finished sketch that no feature uses yet (one drawn in the model) shows that sketch's dimensions, such as the **30** and **12** of a rectangle, to change the same way. A sketch a feature uses is not drawn; click that feature's faces instead. A sketch set not to be picked shows nothing.
- A click on empty space, or on a face of another feature, takes the sizes away or moves them. The boxes are hidden while a sketch is open or a command runs. A body that came from an imported file shows nothing.

## The numbers that drive a part

| Where | What you can change |
|---|---|
| Sketch | Every dimension: lengths, distances, radii, diameters, angles |
| Extrude and Cut | Depth, end condition, direction, boss or cut |
| Revolve and revolved cut | Angle, axis, boss or cut |
| Hole | Diameter, depth, through all, counterbore diameter and depth |
| Fillet, Chamfer, Shell | Radius, distance, wall thickness and direction, and which edges or faces |
| Linear and Circular | Count, spacing or angle, direction or axis |
| Part | Curves (how finely round shapes are faceted) |
| Drawing | Where the section cuts, the detail's size and scale, GD&T values |

## Plan the part so the right numbers drive it

The numbers you give are the ones you can change. A few habits make later changes behave:

- **Dimension what matters for the job.** If a hole must stay 15 mm from an edge, dimension it from that edge, not from the origin.
- **Fully define sketches.** Then a change moves only what it should (see [Fully define a sketch](topic:relations-dimensions)).
- **Use relations for intent.** Equal on two holes means one diameter drives both. Symmetric shapes: put the origin on the center line, or use Midpoint.
- **Sketch on faces made by features.** A sketch on an extrude's end face moves when the depth changes.
- **Pattern instead of copying.** One hole patterned eight times has one diameter to change.

## Beyond single numbers

- **One number driving several:** use parameters and equations: [Drive a part with parameters](topic:parameters).
- **Several sizes of one part:** save each as a [configuration](topic:design-tables); they are kept in the part file.
- **Arithmetic in a number box:** type `40/2` and the box takes 20; see [what a size box reads](topic:relations-dimensions). Start it with `=`, as in `=width / 2`, to keep it as an equation; see [Equations both ways](topic:equations-two-way).
- **Other units:** size boxes show the part's own unit (see [Show and type sizes](topic:part-units)). Whatever it is, you can type `2in` or `1 1/2in` in a size box. After `=`, and in a parameter, write an inch fraction as a decimal (`0.375in`) or as `(3/8)*1in`.

See [What is not built yet](topic:not-built-yet).
