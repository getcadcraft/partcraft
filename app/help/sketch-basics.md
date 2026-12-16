---
title: Draw your first sketch
summary: Open a sketch on a plane or a flat face, draw lines, rectangles, circles, arcs, points and centerlines, round a corner, select, drag and delete.
section: tasks
order: 10
keywords: sketch, draw, line, rectangle, square, circle, arc, point, centerline, construction, fillet, sketch fillet, round corner, fillet arc, fillet circle, fillet ellipse, snap, select, window, drag, profile, sketch color, colour, guide, level, plumb, level and plumb guides
---

Every solid starts as a sketch: a flat drawing on a plane. This walkthrough covers the drawing tools. Tying the sketch down with relations and dimensions is in [Fully define a sketch](topic:relations-dimensions).

## Start a sketch

You can sketch on a base plane or on any flat face of the part.

1. Pick where to sketch:
   - a base plane: click **Front plane**, **Top plane** or **Right plane** in the history, or click the plane in the view;
   - a flat face: click the face in the view. The whole face highlights.
2. Choose {{ui:Sketch}} in the toolbar or press {{key:S}}. (With a face picked you can also choose {{ui:Sketch on this face}} in the right panel; with a plane, {{ui:Sketch on it}}.)

The view turns square to the plane, the sketch tools appear in the toolbar, and the Line tool is ready. If you press {{ui:Sketch}} with nothing picked, the base planes show and the status bar says "Click a plane or a flat face to sketch on. Esc stops."

:::note
A curved face cannot hold a sketch: "That face is curved. Pick a flat face or a plane to sketch on."
:::

**A sketch on a face follows that face.** If the face was made by a sketch edge or an extrude's end, the new sketch moves when the feature changes (a deeper pocket takes the sketch on its floor with it). If the panel says the face is "Fixed where picked", the sketch stays where the face is now.

## The drawing tools

Each tool has a toolbar button and a key. Choose the same button again, press {{key:S}}, or press {{key:Esc}} to go back to Select.

| Tool | Key | How to draw |
|---|---|---|
| {{ui:Line}} | {{key:L}} | Click the start, then click each next point. Lines chain end to end. End the chain with {{key:Esc}}, {{key:Enter}}, a right-click or a double-click. Clicking an existing point also ends it |
| {{ui:Rectangle}} | {{key:R}} | Click one corner, then the opposite corner. You get four lines joined at the corners, two horizontal and two vertical. Hold {{key:Shift}} for a square (in the lab) |
| {{ui:Circle}} | {{key:C}} | Click the center, then a point on the circle |
| {{ui:Arc}} | {{key:A}} | Click the center, then the start, then the end. The arc runs the way you move the pointer round the center |
| {{ui:Point}} | {{key:P}} | Click. A point on its own marks a hole center for {{ui:Hole}} |
| {{ui:Centerline}} | {{key:N}} | Like a line, one segment at a time. Drawn dashed; it is construction geometry, used as a revolve axis or a reference |
| {{ui:Fillet}} | {{key:F}} | Click a corner, or two curves one after the other, type the radius, press {{key:Enter}}. See **Round a corner** below |
| {{ui:Spline}} | {{key:B}} | Click the points the curve passes through; {{key:Enter}} ends, a click on the first point closes it. See [Splines, trim, offset and other sketch tools](topic:sketch-tools) |
| {{ui:Trim}} | {{key:T}} | Click the piece of a curve to remove, up to the nearest crossings |
| {{ui:Dimension}} | {{key:D}} | See [Fully define a sketch](topic:relations-dimensions) |

While you draw, a small box next to the pointer shows the length, the size, the diameter or the radius.

**A square** (in the lab). Hold {{key:Shift}} while you place the second corner: the preview is a square whose side is the larger of the two distances, across or up, toward the pointer. Click with {{key:Shift}} still down and the square gets an [Equal relation](topic:sketch-relations) between two neighbouring sides, so a dimension on one side sizes both; it is one undo step with the rectangle. Let go of {{key:Shift}} before the click for a free rectangle. {{ui:Rectangle from center}} does the same. With the first corner tied to a point or a curve, the second corner of a square is left free. Sizes typed in the boxes are used as typed. {{key:Shift}} means a square only while a rectangle waits for this corner; with Select it still adds to the selection.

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

### Level and plumb guides

Place a new point exactly level with, or plumb above or below, a point that is already there. **This is in the lab**, not in a released PartCraft yet.

1. While a drawing tool is on, rest the pointer on a point (an end, a corner, a center, the origin) for a moment, or touch it. A small circle marks it as remembered. Up to four points are remembered; choosing another tool forgets them.
2. Move away. When the pointer is level or plumb with a remembered point, a dashed guide appears from it.
3. Click. The point you place is exactly on the guide and gets a {{ui:Horizontal}} or {{ui:Vertical}} relation to the remembered point, so it stays level or plumb when that point moves. Where two guides cross, it gets both.

A relation that the sketch already implies is not added. Hold {{key:Alt}} to switch the guides off for a moment. With automatic relations off in Settings, the guides still place the point but add no relation.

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
- Press {{key:Delete}} or {{key:Backspace}}, or choose {{ui:Delete}} in the right panel, to delete the selection. Deleting geometry deletes the relations on it.

## Zoom and pan in the sketch

- Roll the wheel to zoom at the pointer.
- Drag with the middle or right button to pan.
- {{ui:Fit}} in the toolbar or the right panel fits the sketch in the view. In a sketch the {{key:F}} key is the Fillet tool, not Fit.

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
