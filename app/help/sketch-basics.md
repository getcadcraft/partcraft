---
title: Draw your first sketch
summary: Open a sketch on a plane or a flat face, draw lines, rectangles, circles, arcs, points and centerlines, round a corner, select, drag and delete.
section: tasks
order: 10
keywords: keep the view, turned view, square to the sketch, when a sketch opens, free to turn, turned rectangle, make level, show sizes, hide dimensions, sketch, draw, line, rectangle, square, circle, arc, point, centerline, construction, fillet, sketch fillet, round corner, fillet arc, fillet circle, fillet ellipse, snap, select, window, drag, profile, sketch color, colour, guide, level, plumb, level and plumb guides, other sketches, snap to another sketch, see other sketches, faded sketches, ghost sketch, sketch steps, steps of a sketch, go back a step in a sketch
---

Every solid starts as a sketch: a flat drawing on a plane. This walkthrough covers the drawing tools. Tying the sketch down with relations and dimensions is in [Fully define a sketch](topic:relations-dimensions).

For lines that leave one plane (the path of a frame or a bent rod), draw a [3D sketch](topic:sketch-3d).

## Start a sketch

You can sketch on a base plane, on any flat face of the part, or (in the lab) on a cylinder or a cone, laid flat. Other curved faces open the main plane that faces you (below).

1. Pick where to sketch:
   - a base plane: click **Front plane**, **Top plane** or **Right plane** in the history, or click the plane in the view;
   - a flat face: click the face in the view. The whole face highlights.
2. Choose {{ui:Sketch}} in the toolbar or press {{key:S}}. (With a face picked you can also choose {{ui:Sketch on this face}} in the right panel; with a plane, {{ui:Sketch on it}}.)

The view turns square to the plane (or stays as it is, see [Keep the view](topic:sketch-basics#keep-the-view); in the lab), the sketch tools appear in the toolbar, and the Line tool is ready. If you press {{ui:Sketch}} with nothing picked, the base planes show and the status bar says "Click a plane or a flat face to sketch on. Esc stops."

**Starting a sketch on a cylinder or a cone** (in the lab). Click the round face and press {{ui:Sketch}} (or press it first, then click the face). The face is shown laid flat, its outline and seam drawn as guide lines, and what you draw is shown wrapped on the face. It is used by {{ui:Emboss}}: see [A sketch on the round face itself](topic:emboss#a-sketch-on-the-round-face-itself-in-the-lab).

**Starting a sketch on another curved face** (in the lab). A curved face such as a sphere or a free-form surface cannot hold a sketch itself, so the sketch opens on the base plane that faces you most squarely: **Front**, **Top** or **Right**. The status bar names the plane. Press {{ui:Sketch}} and click the face, press {{ui:Sketch}} with the face already picked, or choose {{ui:Sketch facing this view}} in the right panel (on a cylinder or a cone only this button opens the plane). Turn the view first to choose another plane. For a cross hole through a cylinder, look at it from the side, click the wall, choose {{ui:Sketch facing this view}}, draw a circle and cut it through. The sketch is on the base plane, not on the face, so it does not follow the face when the part changes.

:::note
Moving an existing sketch to another plane still needs a plane or a flat face: a click on a curved face says "That face is curved. Pick a flat face or a plane to sketch on."
:::

**A sketch on a face follows that face.** If the face was made by a sketch edge or an extrude's end, the new sketch moves when the feature changes (a deeper pocket takes the sketch on its floor with it). If the panel says the face is "Fixed where picked", the sketch stays where the face is now.

## The drawing tools

Each tool has a toolbar button and a key. Choose the same button again, press {{key:S}}, or press {{key:Esc}} to go back to Select.

| Tool | Key | How to draw |
|---|---|---|
| {{ui:Line}} | {{key:L}} | Click the start, then click each next point. Lines chain end to end. End the chain with {{key:Esc}}, {{key:Enter}}, a double-click, or a right-click and {{ui:Finish}}. Clicking an existing point also ends it |
| {{ui:Rectangle}} | {{key:R}} | Click one corner, then the opposite corner. You get four lines joined at the corners, two horizontal and two vertical. Hold {{key:Shift}} for a square (in the lab) |
| {{ui:Circle}} | {{key:C}} | Click the center, then a point on the circle |
| {{ui:Arc}} | {{key:A}} | Click the center, then the start, then the end. The arc runs the way you move the pointer round the center |
| {{ui:Point}} | {{key:P}} | Click. A point on its own marks a hole center for {{ui:Hole}} |
| {{ui:Centerline}} | {{key:N}} | Like a line, one segment at a time. Drawn dashed; it is construction geometry, used as a revolve axis or a reference |
| {{ui:Fillet}} | {{key:F}} | Click a corner, or two curves one after the other, type the radius, press {{key:Enter}}. See **Round a corner** below |
| {{ui:Spline}} | {{key:B}} | Click the points the curve passes through; {{key:Enter}} ends, a click on the first point closes it. See [Splines, trim, offset and other sketch tools](topic:sketch-tools) |
| {{ui:Trim}} | {{key:T}} | Click the piece of a curve to remove, up to the nearest crossings |
| {{ui:Dimension}} | {{key:D}} | See [Fully define a sketch](topic:relations-dimensions) |

While you draw, a small box next to the pointer shows the length, the size, the diameter or the radius. A diameter box has the sign Ø in front of it; you type the number, and Ø12 is read as 12 too.

**A square** (in the lab). Hold {{key:Shift}} while you place the second corner: the preview is a square whose side is the larger of the two distances, across or up, toward the pointer. Click with {{key:Shift}} still down and the square gets an [Equal relation](topic:sketch-relations) between two neighbouring sides, so a dimension on one side sizes both; it is one undo step with the rectangle. Let go of {{key:Shift}} before the click for a free rectangle. {{ui:Rectangle from center}} does the same. With the first corner tied to a point or a curve, the second corner of a square is left free. Sizes typed in the boxes are used as typed. {{key:Shift}} means a square only while a rectangle waits for this corner; with Select it still adds to the selection.

**A rectangle that is free to turn** (in the lab). While {{ui:Rectangle}} is the tool, the right panel has **{{ui:Free to turn}}**, off to start with. On, the rectangle you draw from two corners gets one Perpendicular and two Parallel [relations](topic:sketch-relations) instead of Horizontal and Vertical: dragging a corner with Select turns and stretches it, and its corners stay square. To change a rectangle drawn earlier, right-click one of its sides or corners with Select: **{{ui:Free to turn}}** swaps the relations of a level one, and **{{ui:Make level}}** swaps them back and turns it to the nearer level. Each is one undo step. {{ui:Make level}} is refused when a size or relation holds the rectangle turned (an angle to a fixed line, for example), and names it. {{ui:Rectangle from center}}, {{ui:Three-point rectangle}} and {{ui:Rounded rectangle}} draw as before.

### Type the size as you draw

After the first click of a line, rectangle, circle or arc, you can type the size instead of clicking it. Typing a number, or `(`, opens the box beside the pointer with it already in. The box also takes a sum, a fraction or a unit, such as `(30-4)/2` or `1/2in` (see [What a size box reads](topic:relations-dimensions); in the lab):

| Tool | Boxes ({{key:Tab}} moves to the next) | What happens on {{key:Enter}} |
|---|---|---|
| {{ui:Line}}, {{ui:Centerline}} | Length, then Angle (°) from the sketch's X axis | The line is drawn that long, toward the pointer or at the typed angle; the chain goes on from its end |
| {{ui:Rectangle}} | Width, then Height | The rectangle is drawn from the first corner toward the pointer; a size you did not type comes from the pointer |
| {{ui:Circle}} | Diameter | The circle is drawn at that diameter |
| {{ui:Arc}} | Radius after the center, then Arc angle (°) after the start | The start goes that far from the center; then the arc goes that far round, the way you moved the pointer |

In a part set to inches, a number typed without a unit is read in inches and the dimensions are drawn in inches (see [Show and type sizes in inches or millimeters](topic:part-units)).

Each size you typed becomes a **driving dimension** in the same step, so the sketch comes out sized: {{key:Mod+Z}} takes away the shape and its dimensions together. Clicking instead of pressing {{key:Enter}} keeps what you typed and takes the rest from the click. {{key:Esc}} closes the box and goes back to the pointer.

Turn this off in {{ui:Settings}} › {{ui:PartCraft}} › **Dimension as you draw** if you only want to draw by clicks. See [PartCraft settings](topic:settings).

{{ui:More}}, at the end of the sketch tools, holds the control-point spline, Extend, Offset, Mirror, Polygon, Slot, Ellipse, Elliptical arc, Tangent arc, Conic, Text, the linked sketch patterns and Project edge: see [Splines, trim, offset and other sketch tools](topic:sketch-tools) and [Ellipses, conics, tangent arcs and splines](topic:sketch-curves) and [Text in a sketch](topic:sketch-text).

### Snapping

Snapping adds relations for you, so the sketch stays joined when it moves:

- On an **end point or the origin**, a small square shows. The new point is made coincident with it.
- On a **line, circle or arc**, a small cross shows. The new point is put on that curve.
- A line within 3 degrees of horizontal or vertical snaps to it and gets a horizontal or vertical relation. The label shows "H" or "V".

To avoid a snap, zoom in so you click farther from the point or curve.

### Points of other sketches

**This is in the lab**, not in a released PartCraft yet. The drawing tools also catch points of your **other sketches**: the two ends of their lines and arcs, the middle of their lines, the centers of their circles and arcs, and their single points (construction geometry too). Near one, a small diamond with a dot shows, with whose point it is, for example "Sketch1: end point". Click, and the point is placed exactly there.

While {{ui:Other sketches}} is on, the **curves** of those sketches also stay on screen whatever tool you have, faded and thin (their construction geometry dash-dotted), so you can see what you are drawing around. They are there to look at: you cannot pick, drag or box-select them, and drawing never changes them. With {{ui:Project edge}}, Trim or Extend on they are drawn thin and dashed instead, because those tools use them (see [Trim and extend](topic:sketch-tools)).

- The point is **placed, not tied**: no relation joins the two sketches, so changing the other sketch later does not move it.
- On a parallel plane, or a plane at an angle, the other sketch's points are dropped straight onto the plane you are drawing on.
- The open sketch's own points and the origin come first; a point of another sketch comes before the open sketch's lines and circles.
- Only sketches that come earlier in the history, and are not hidden or suppressed, are shown and caught. Of their lines and circles the drawing tools catch only those points, not any place along them.
- {{ui:Other sketches}} on the sketch bar turns the faded curves and the catching off and on together; PartCraft remembers your choice in this browser.
- While you are editing a [sketch block](topic:sketch-blocks), the other sketches are not shown or caught.

### Level and plumb guides

Place a new point exactly level with, or plumb above or below, a point that is already there. **This is in the lab**, not in a released PartCraft yet.

1. While a drawing tool is on, rest the pointer on a point (an end, a corner, a center, the origin) for a moment, or touch it. A small circle marks it as remembered. Up to four points are remembered; choosing another tool forgets them.
2. Move away. When the pointer is level or plumb with a remembered point, a dashed guide appears from it.
3. Click. The point you place is exactly on the guide and gets a {{ui:Horizontal}} or {{ui:Vertical}} relation to the remembered point, so it stays level or plumb when that point moves. Where two guides cross, it gets both.

A relation that the sketch already implies is not added. Hold {{key:Alt}} to switch the guides off for a moment. With automatic relations off in Settings, the guides still place the point but add no relation.

## Keep the view

In the lab. Set {{ui:Settings}}, {{ui:PartCraft}}, {{ui:When a sketch opens}} to **{{ui:Keep the view}}** and opening or editing a sketch leaves the camera where it is. You draw and edit in the turned view: what you click lands where the line of sight meets the sketch plane, so circles look like ellipses while their sizes stay true.

- **Turn the view** with a middle-button drag (also in the middle of a line chain), the view cube or the arrow keys.
- **Move** it with a right-button drag or {{key:Shift}} and a middle-button drag, **zoom** with the wheel. {{ui:Fit}} on the toolbar frames the sketch without turning.
- **Seen edge-on** (within 5 degrees of the plane) the drawing tools place nothing and the status bar says so. You can still select and type a dimension.
- **{{ui:Square to the sketch}}** on the sketch bar ({{key:V}}) turns the view square to the plane, and again brings back the view you had. It works with either setting.
- With {{ui:Keep the view}}, finishing the sketch leaves the view you were sketching in.

## Round a corner

1. Press {{key:F}} or choose {{ui:Fillet}}.
2. Click the corner point where two curves meet. Or click one curve and then the other: lines, arcs, circles and elliptical arcs.
3. A box opens with a suggested radius. Type the radius and press {{key:Enter}}. The tool stays on for the next corner; {{key:Esc}} drops a first curve you have picked.

Each curve is trimmed, or run on if it stops short, to where the round touches it. The round is a tangent arc with a radius dimension, so it stays tangent when the sketch changes. When more than one round of that radius would fit, you get the one nearest your clicks, so click each curve close to the corner, on the part you want to keep.

- **A whole circle** is not trimmed: the round is added touching it and the other curve is trimmed. This also rounds a line into a circle it does not reach, if the radius is big enough to bridge the gap. The circle stays a whole circle, so it still counts as a closed shape of its own in the profile; trim it if you want one outline.
- **An elliptical arc** is trimmed like an arc. A whole ellipse is refused: trim it to an elliptical arc first. Two ellipses cannot be rounded into each other.
- Relations that only held for the full curve, such as a line's length, are removed, and the status line says how many.

Messages you may see: "That radius does not fit: it would use up a whole curve.", "No round of that radius touches both curves.", "Those are the same curve. Click two different curves.", "More than two curves meet there. Click the two curves to round." and, for two lines that meet, "That radius is too big for these lines."

Not built: fillets on splines and conics, a round where three or more curves meet, and chamfers on curves.

:::tip
A sketch fillet rounds a corner of the profile, so the extrude gets rounded vertical edges. To round edges of the solid itself (for example the top edges of a plate), use the {{ui:Fillet}} feature on the part instead: see [Round, bevel and hollow](topic:fillet-chamfer-shell). In a sketch, the toolbar's Fillet is the sketch tool; on the part, it is the feature.
:::

## Construction geometry

Construction lines, circles and arcs are dashed and gray. They guide the sketch but are not part of the profile that gets extruded or revolved.

1. Select the lines, circles or arcs.
2. Press {{key:Q}} or choose {{ui:Construction}}. Press it again to switch them back.

## Select, drag and delete

Press {{key:S}} (or {{key:Esc}} until no tool is active) for Select.

- Click a point, line, circle, arc, relation symbol or dimension to select it. {{key:Shift}}+click adds to the selection or takes away. On Windows and Linux {{key:Ctrl}}+click does the same; on a Mac, ⌘+click.
- Drag on empty space to draw a window: everything fully inside it is selected.
- Drag a point or a line to move it. The solver keeps every relation and dimension as it moves, so only free geometry moves. Drag a circle's edge to change its radius.
- Drag a dimension's number to move the label.
- While you hold a point, a line or picked curves, the mouse wheel moves them by one small step (in the lab), and while you draw a line it sets the length in steps. See [The wheel while you drag other things](topic:change-sizes#the-wheel-while-you-drag-other-things).
- Press {{key:Delete}} or {{key:Backspace}}, or choose {{ui:Delete}} in the right panel, to delete the selection. Deleting geometry deletes the relations on it.

### Show sizes only when you pick

**{{ui:Show sizes always}}**, under {{ui:More}} beside {{ui:Hide relation symbols}}, is on to start with: every dimension of the sketch is drawn (in the lab). Switch it off to clear a busy sketch. A size then shows when you pick or point at a line, circle or point it measures, when you select it in the list of relations in the right panel, and when a window selection takes what it measures. A size in conflict, or not solved, always shows. Hidden sizes still hold the sketch, and only a size that is drawn can be clicked. The choice is yours and is kept in this browser, not in the part. It is separate from **Show sizes on click**, which is about the model view.

## Zoom and pan in the sketch

- Roll the wheel to zoom at the pointer.
- Drag with the middle or right button to pan.
- {{ui:Fit}} in the toolbar or the right panel fits the sketch in the view. In a sketch the {{key:F}} key is the Fillet tool, not Fit.

## Preview and Presentation

(in the lab) Two ways to look at the open sketch. Neither is saved in the part.

**Preview**, {{key:Shift+W}} or {{ui:Sketch preview}} in the Views menu, takes the menu bar, toolbars, side panels, history, sketch bar and status row off the screen and leaves the sketch. You keep drawing: every tool and key works, the value box and messages still show, and {{key:Mod+K}} opens the command search. {{key:Esc}} ends the running tool first; with no tool running and nothing picked it leaves Preview. {{ui:Leave preview}} in the corner does the same, and so does leaving the sketch.

**Presentation**, {{key:Shift+P}} or {{ui:Sketch presentation}} in the Views menu, shows only the drawing, in full screen where the browser allows it: the lines and the words of the sketch in one color, and every closed outline filled, with its holes left open. Construction lines, the grid, axes, points, relation symbols and sizes are not shown. An open line, or an outline that branches, is drawn without a fill. It is for looking: the wheel or a pinch zooms, a drag moves the view, {{key:F}} or a double-click fits, and nothing can be picked, moved, deleted or undone. {{key:Esc}} returns to the sketch with the view, tool and selection you had.

## The steps of a sketch

(in the lab) Tick **{{ui:Sketch steps}}** in the Views menu (off to start with, and remembered on this device). While a sketch is open, a strip in the history panel, above the list, then shows the steps you have made in it since you opened it, newest at the right, named as Undo names them. The one the sketch is at is marked.

- Click a step to go back to it: the later steps turn gray. Click a gray step to bring them back. It is the same as pressing {{key:Ctrl+Z}} or {{key:Ctrl+Y}} that many times, and those keys move the mark too.
- A new edit made after going back drops the gray steps, as it does for Undo.
- Point at a step to light up what it added or changed in the sketch.
- With the keyboard the strip is one tab stop: the arrow keys move along it, {{key:Enter}} goes to the step.

Finish the sketch and the strip goes; the history keeps the sketch as one item. Opening it again starts an empty strip. The strip is not shown while you edit a block's definition.

## Finish or cancel what you are drawing

While a shape is half drawn (a circle with its center placed, an arc, a spline, a line chain), a right-click that does not drag shows two entries (in the lab). So do holding a finger still and holding a pen still.

- {{ui:Finish}} keeps what can be kept: a spline with two or more points is made, a line chain ends, and a shape that is not complete yet is dropped.
- {{ui:Cancel}} drops the half-drawn thing and leaves the tool on: no spline is made, and a line chain loses only the segment you had not placed.

A right-drag still moves the view. {{key:Esc}} and {{key:Enter}} work as before.

## Close the sketch

Choose {{ui:Exit}} in the toolbar or {{ui:Exit sketch}} in the right panel, or press {{key:Esc}} until the sketch closes. Each {{key:Esc}} first cancels what is in progress, then returns to Select, then clears the selection, and the next one closes the sketch.

The sketch stays selected, so the next {{ui:Extrude}} or {{ui:Revolve}} uses it.

## Give a sketch its own color

This is in the lab.

The 3D view draws the sketches that no feature uses yet, and the sketch you have selected in the history. To tell several apart, give each a color.

1. Right-click the sketch in the history (or its lines in the view). On a keyboard, press the menu key or {{key:Shift+F10}} on the row.
2. Click one of the eight colors, or choose {{ui:Other…}} for any color.

Its lines take the color and its row gets a dot of it. {{ui:Usual color}} takes it away again. {{ui:Undo}} steps back through color changes. To color several at once, {{key:Mod}}+click them in the history first, then right-click one of them.

- A selected sketch is drawn in the selection color, as before; click elsewhere to see its own.
- While you edit a sketch, its lines keep the colors that say how well it is defined. A dot beside its name shows its own color.
- A sketch a feature uses is drawn only while selected, so its dot in the history is where you see the color.
- With the [marking menu](topic:marking-menu) on the right mouse button, a right-click in the view opens the marking menu: use the history.

A single text of a sketch can have a color of its own: see [A color for one text](topic:sketch-text#a-color-for-one-text). Drawings and exported files carry neither color.

The color is for telling sketches apart on screen. STEP, DXF, drawings and other exported files do not carry it. It is saved in the part; an earlier version of PartCraft opens the part without it, and drops it if you save there.

## Let clicks go through a sketch: Not pickable

This is in the lab.

A sketch you drew in front of a part can be in the way of the pointer. Set it **Not pickable** and it stays drawn, but the pointer goes through its lines: a right-click on them opens nothing, and what lies behind is picked as if the sketch were not there. Nothing is hidden.

- Select the sketch in the history and tick {{ui:Not pickable}} in its properties, or right-click its row in the history and choose {{ui:Not pickable}}. With several sketches selected together ({{key:Mod}}+click), the menu item applies to all of them.
- The history marks the sketch with a small pointer mark. You can still select it there and open it for editing as always; the switch is not in the way of editing.
- Switch it off the same way. Each change is one step of {{ui:Undo}}.
- **Reset display** in the part panel puts every sketch and body back to pickable.
- The switch only decides what the pointer finds in the 3D view. Opening the sketch for editing works as always.

It changes the screen only. It is saved in the part; an earlier version of PartCraft opens the part without it. A CraftScript run from a script does not keep it.

## What makes a good profile

{{ui:Extrude}} and {{ui:Revolve}} use **every closed loop** of the sketch's solid (non-construction) lines, circles, arcs and splines. Loops inside loops become holes.

- Every end must meet exactly one other end. "The profile is open: an end at (12.5, 40) is not joined to anything." names the place.
- No three ends may meet at one point: "The profile branches at (0, 20): more than two ends meet there."
- Points and construction geometry are ignored by the profile.

Next: [Fully define a sketch with relations and dimensions](topic:relations-dimensions).

## A sketch from a photo

**Features › More › Sketch from a photo…** (or the Sketch group in the Feature tree ribbon) traces a picture of a flat part on a plain ground — its outline and its holes — or a pen drawing into a sketch of lines, arcs and circles. Say one length (the width, the height or the longest side) so the sketch has the right size, check what it found in the preview, and choose **Make the sketch**; it can extrude it too, in the same undo step. It is traced on this computer. Corner radii come back within about 5 %, details of a pixel or two are lost, and a photo taken at a slant or with shadows across the part is not straightened: photograph the part square on, with even light.

To keep the photo or a scanned drawing in view and draw over it yourself, see [Reference pictures](topic:reference-pictures).

Piece of sketch geometry you place many times: see [Sketch blocks](topic:sketch-blocks).
