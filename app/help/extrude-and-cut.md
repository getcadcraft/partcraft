---
title: Extrude a boss and cut through it
summary: Turn a sketch into a solid with Extrude, set blind, mid-plane, up-to or two-direction depths, a taper, a twist, a thin wall, or one contour of the sketch, then sketch on a face and Cut a pocket or a through slot.
section: tasks
order: 40
keywords: keep the removed material, keep removed, offcut, plug, cut piece, keep both sides of a cut, direction, along a line, along an edge, along an axis, leaning boss, angled hole, oblique extrude, slanted extrude, extrude at an angle, twist, twisted extrude, helical extrude, spiral, twisted column, start offset, start from face, start at a distance, several features from one sketch, extrude, boss, extruded boss, cut, extruded cut, pocket, through all, blind, mid-plane, reverse, depth, cut-extrude, boss-extrude, pad, up to face, up to next, up to vertex, offset from surface, direction 2, two directions, draft while extruding, taper, taper one side, taper some edges only, only picked edges, pick edges, leaning wall, ramp in a pocket, thin wall, thin feature, thin extrude, tube, pipe, frame, fence, wall from a line, open profile, contour, region, selected contours
---

{{ui:Extrude}} pushes a sketch's closed profile straight out of its plane to make material. {{ui:Cut}} does the same but removes material. Both are the same feature underneath; you can switch one to the other later.

A cut that does not reach the part says so on its step: "This cut removes nothing: it does not reach the part." Check {{ui:Reverse direction}}, the depth and where the sketch is.

## Extrude a boss

1. Draw a closed profile and close the sketch (see [Draw your first sketch](topic:sketch-basics)). It stays selected.
2. Choose {{ui:Extrude}}.

A 10 mm solid appears, "Extrude1" joins the history with its sketch indented under it, and the status bar says "Extrude1 added. Change its numbers on the right."

**Which sketch is used:** the sketch you just closed, or the sketch selected in the history. With nothing selected, PartCraft takes the most recent sketch that no feature uses yet. If there is none: "Make a sketch first: pick a plane, Sketch, draw a closed profile, Exit."

### Set the depth and direction

In the right panel:

| Setting | Choices | Default |
|---|---|---|
| **Operation** | Boss (add material), Cut (remove material), Intersect (keep the overlap), New body (needs the Exact Solids add-on), New part (only in a part opened from an assembly with Edit part: [Extrude a new part](topic:build-assembly#extrude-a-new-part-from-a-part-you-are-editing)) | Boss |
| **End** | Blind (a depth), Mid-plane (both ways), Through all, Up to face or plane, Up to next face, Up to vertex, Offset from face | Blind |
| **Depth (mm)** | Any size above zero (shown for Blind and Mid-plane) | 10 |
| **Reverse direction** | Grows to the other side of the sketch plane (not shown for Mid-plane) | Off |
| **Start** | From the sketch plane, Offset from the sketch plane, From a face or plane (see below) | From the sketch plane |

Type a number and press {{key:Enter}} or {{key:Tab}}: the part rebuilds immediately. **Mid-plane** puts half the depth on each side of the sketch.

### Where it starts

**Start** says where the feature begins. The default, **From the sketch plane**, starts on the sketch. The other two let you build several features from one sketch without drawing extra offset planes:

- **Offset from the sketch plane**: type **Start offset (mm)**. A positive number moves the start the way the feature runs (a boss grows away from the sketch plane, a cut goes into the body); a negative one moves it back. **Reverse direction** flips both the feature and the way a positive offset runs.
- **From a face or plane**: pick a flat face (Pick, then click it) or a reference plane. It must be parallel to the sketch. If it is not: "The face or plane it starts from is not parallel to the sketch." The start follows the face when the model changes.

The profile is the sketch's, just moved to the start. Everything else is measured from the start: a **Blind** depth, **Mid-plane** (centered on the start), a **Second direction**, **Through all**, and the up-to ends below. An end that is behind the start fails with the same "behind" message as before, for example a face that the offset has already passed. With **Up to next face**, faces the start has passed are not counted. A Revolve has the same **From the sketch plane** and **Offset** choices (a positive offset is along the sketch's normal); it has no face start. Both kernels build it, with or without Exact Solids. A Revolve can also end up to a face, a plane or a point: see [End at a face, a plane or a point](topic:revolve).

### Up to a face, the next face or a vertex

These ends work in every version, with or without the Exact Solids add-on:

- **Up to face or plane**: **Up to** takes a flat face (Pick, then click it) or a reference plane. A face parallel to the sketch gives an exact depth; a slanted one cuts the end on the slope. If the face is behind the sketch: "… Try Reverse direction."
- **Up to next face**: stops at the first flat face of the body the extrusion meets, ahead of the sketch (the face the sketch sits on does not count). If that face is curved it says so: use a depth, or Up to face on a flat face.
- **Up to vertex**: stops level with a vertex (click near the end of an edge) or a point feature.
- **Offset from face**: like Up to face, stopping **Offset (mm)** short of it (measured square to the face).

These ends work for **Add** and **Cut**, and with **Reverse direction**. They have one direction, so a second direction does not go with them (the feature says so). A taper does go with them. Up to a curved face is not built yet: see [What is not built yet](topic:not-built-yet).

### Two directions, taper, twist, one contour

- **Second direction** (Blind): also extrudes **Second depth (mm)** to the other side of the sketch. A **Taper** goes with it: each side leans by its own angle (**Taper 2** for the second).
- **Taper (°)**: the sides lean in as they go (negative: out), like a draft. At a distance *w* from the sketch the outline is drawn in by *w* · tan(taper), so a 40 mm wide boss 20 mm deep with 5° is 36.5 mm wide at the top. A hole in the profile grows as the outline shrinks, so walls get thinner. With **Mid-plane** the two halves each lean in from the sketch plane by the same angle: a 40 mm wide square 20 mm deep with 5° is 40 mm at the sketch plane and 38.25 mm at each end. With a **Second direction** a second field, **Taper 2 (°)**, sets the angle of the second side; it starts out the same as **Taper**. A taper does not go with Through all, and the "too large" message is judged for each half. It works with or without the Exact Solids add-on. The two ends of a tapered feature can be sketched on; its leaning sides are not offered as sketch planes. If the far outline would fold over itself or a loop would vanish, the feature says the taper is too large: use a smaller angle or depth. Where an arc meets another curve at a sharp corner the corner is made in 24 slices.
- **Taper on some edges only** (0.16, in the lab). Under **Taper** (it appears once an angle is typed), set **Taper applies to** to **Only picked edges**, press **Pick edges** and click a line or arc of the outline in the view, or one of the side walls; click it again to drop it. **Remove** in the list does the same. Only the walls of the picked curves lean; the others stay square, and the corners move along them. On a 60 × 40 rectangle 20 deep with 10° on one long side, the top is 60 long and 40 − 20 · tan 10° = 36.47 wide. With nothing picked every edge still leans. On a **Cut**, a positive angle slopes a picked side in toward the middle of the pocket as it goes down (a ramp); a negative angle draws it out under the face (an undercut). A picked line of a hole leans that wall of the hole, the same way as with all edges. With a **Thin wall** the picked curve leans on both faces of the wall. The limits: not together with a **Twist**; built by the default kernel only, so with the Exact Solids add-on on the step says so; if a leaning wall would pass the opposite side the taper is too large; an arc or a circle that no longer meets its neighbor (for example a slot side drawn outward, away from its round end) is refused: pick that edge too or use **All edges**. If a picked curve is deleted from the sketch the step names it: pick again. A part that uses this is saved as a newer file version, which older versions of PartCraft refuse with a message.
- **Direction**: **Square to the sketch** (the default) or **Along a line**. With Along a line the outline travels along a line you pick from the list: the X, Y or Z axis, an axis or the normal of a reference plane, the axis of a revolve, a line of an earlier sketch, or a straight edge you picked in the view. A leaning boss or an angled hole then follows the geometry it lines up with, and when a sketch line moves the feature follows it after the rebuild (a picked edge is held as a fixed line, so it stays where it was when the part changes). The line runs to the side the sketch faces, whichever way it was drawn; **Reverse direction** turns it round. **Depth** is measured along the line, so a 40 mm depth at 30° from the sketch's normal is 40 × cos 30° = 34.64 mm tall and its volume is the outline's area × 40 × cos 30°; tick **Depth square to the sketch** to measure the depth square to the sketch plane instead (the top of the boss is then exactly that high). **Mid-plane** goes half the depth each way along the line, and **Through all** on a cut clears the whole part. It works with **Blind**, **Mid-plane**, **Through all** and **Second direction**, for **Add** and **Cut**; it is refused in words with a **Twist** or **Taper**, and when the line lies in the sketch plane or within 1° of it. **Up to a face**, **Up to a vertex**, **Up to the next face** and **Offset from a face** work along a line too: the end sets the height, measured square to the sketch, at which the outline reaches the vertex or the face along the line. A 20 × 20 square along a line leaning 30°, ending Up to a vertex 40 mm over the sketch, is 400 × 40 = 16000 mm³ and its top is the square moved 40 × tan 30° = 23.094 mm sideways; move the vertex and the boss follows. A face parallel to the sketch gives a plain height; a slanted face cuts the leaning solid back to its plane, so the volume is the area times the height at which the line through the outline's center meets the plane. A line that runs parallel to the face, a face behind the sketch, and a curved face to end on are refused in words. With Exact Solids on, a vertex and a face parallel to the sketch are exact; a slanted face and Up to the next face are built by the default kernel and the status bar says so. The leaning sides are not offered as sketch planes. With the Exact Solids add-on on, the add-on builds it too: the faces have the same names as a square extrude's, so fillets and holes on them work, and a STEP file holds true faces. An outline of straight lines gives flat faces. An outline with arcs or circles (a round boss, an angled drilled hole) gives slanted round faces, which the status bar and the part's properties report as **approximate**; a pattern or mirror of such a feature, or one in a part with several bodies, builds the whole part on the mesh kernel and says why. A [SolidWorks macro](topic:solidworks-exchange) leaves such a feature out and says so. A part that uses it is saved as a newer file version (46), which older versions of PartCraft refuse with a message rather than building the feature square. Along a line is new in 0.14, its Exact Solids build in 0.16, and both are in the lab.
- **Direction: Normal to a face** and **Through two points** (0.16, in the lab). Normal to a face runs the outline along the normal of a flat face you pick in the view: press {{ui:Pick}} beside {{ui:Face}} and click the face. A slanted face (a chamfer) gives a slanted boss; a face parallel to the sketch gives the same boss as Square to the sketch. Through two points runs it along the line from {{ui:First point}} to {{ui:Second point}}, two corners picked in the view: click near the end of an edge for its corner. Both run to the side the sketch faces whichever way they point, and **Reverse direction**, **Depth square to the sketch**, the ends and the Exact Solids build work as for Along a line. The face and the points are followed by name when the part changes: make the block longer and a boss through two corners leans further. They are refused in words when the face is not flat, when it is gone, when its normal lies in the sketch plane (within 1°), when the two points are at one place, when a picked face or corner is made by this step or a later one (the direction would chase itself), and with a Twist or Taper. A part that uses either is saved as file version 156, which older versions of PartCraft refuse by their version.
- **Length: From the part** (0.16, in the lab). With a typed depth (**Blind** or **Mid-plane**), press {{ui:Pick}} beside {{ui:Length}}, click one edge or two faces or edges in the view, then press {{ui:Take from the part}}. The depth becomes a measured parameter named after the step (`Extrude2_length`, unique) and a chip such as "distance, Extrude1 bottom to Extrude1 top" takes the place of the Pick button; the boss is that long, and when you change what it measures (Extrude1 to 35 high) the depth follows after the rebuild. The × on the chip turns the depth back into the number it shows and removes the parameter when nothing else uses it. A face, edge or corner that this step or a later one makes is refused in words (the length would chase itself). Up to a face and the other ends set the length their own way, so Length is offered only with Blind and Mid-plane. See [Keep a measurement as a parameter](topic:measure).
- **Twist (°)**: the outline turns as it rises, from 0° at the sketch to the angle you type at the end, for **Add** and **Cut** (from −3600° to 3600°). Each outline turns about its own center, and its holes turn with it. A positive angle turns counterclockwise seen from the end looking back at the sketch. With **Mid-plane** the sketch stays as drawn, one half turns by half the angle and the other by half the angle the other way. A **Taper** goes with it, so the shape narrows or widens as it turns. Type `=` and a parameter name to drive the angle. The sides are flat facets, in steps of 5° or less, so they are approximate; they are not offered as sketch planes. Twist works with **Blind** and **Mid-plane**; it is greyed out with **Through all**, the up-to ends and a **Second direction**. With the Exact Solids add-on on, a part with a twisted extrude is built on the mesh kernel. A [SolidWorks macro](topic:solidworks-exchange) leaves a twisted extrude out, and a part sent to a building element with one goes as a mesh. A part with a twist is saved as a newer file version, which older versions of PartCraft refuse with a message. Twist is new in 0.14 and is in the lab.
- **Regions**: **Pick regions**, then click inside the loops to extrude; only those regions are used (a circle inside a square: click inside the circle for a cylinder, between them for a plate with a hole). **All** goes back to every loop.

### Thin wall

Tick **Thin wall** to make a wall along the lines of the sketch instead of filling the outline: a tube from one circle, a frame from one rectangle, a fence from a few joined lines.

| Setting | What it does |
|---|---|
| **Thickness (mm)** | The thickness of the wall (2 to start with) |
| **Side** | **Inside**, **Outside**, or **Both sides** (half the thickness on each side of the line) |

- A closed outline gets a wall between itself and a copy offset by the thickness. Every outline gets its own wall, a circle inside a rectangle too, and picked **Regions** are not used.
- An open chain of lines and arcs gets flat ends. **Inside** is the side the chain bends toward; for a single straight line it is the left of the way you drew it. Without **Thin wall** an open sketch still does not extrude.
- A new Extrude of an open sketch shows the open-profile message until you tick **Thin wall**.
- A taper works with a thin wall: both faces lean into the wall, so it gets thinner (a negative angle: thicker).
- If the wall is too thick for a bend or a circle, or two walls run into each other, the feature says so. Sketch text cannot be made into a thin wall, and lines may not branch. A spline can be offset only where it joins its neighbors smoothly.
- [Revolve](topic:revolve) has the same **Thin wall** settings.
- **Thickness (mm)** is a plain number: a parameter or an equation does not drive it yet.
- Saving a part with a thin wall writes a newer file version, which older versions of PartCraft refuse with a message.

Below these, **Sketch dimensions** lists the sketch's driving dimensions, so you can change the profile's sizes without opening the sketch.

:::note
**Through all is only for cuts.** A boss set to Through all fails with "Through all is for cuts. Use a depth for a boss." Switching a feature from Cut back to Boss changes Through all to Blind for you.
:::

## Cut a pocket

1. Click the flat face you want to cut into. It highlights, and the right panel says **Face**.
2. Choose {{ui:Sketch on this face}} (or {{ui:Sketch}} in the toolbar).
3. Draw the pocket's outline, for example a rectangle, and dimension it.
4. Choose {{ui:Exit}}.
5. Choose {{ui:Cut}}. It starts as **Through all**: it removes material right through the part.
6. For a pocket, set **End** to **Blind (a depth)** and type the **Depth (mm)**.

A cut goes into the material, away from the face you sketched on. If the status bar says "There is nothing to cut on that side of the sketch. Try the other direction.", tick **Reverse direction**.

A sketch on the pocket's floor follows the floor: change the pocket depth and the sketch moves with it.

## Keep what a cut removes

Tick **Keep the removed material** on a cut and the material it takes out stays in the part as a body of its own, for example the plug from a hole, or the lid from a pocket. It needs the Exact Solids add-on, because the default kernel keeps one solid: with the add-on off the box is greyed out and says so.

1. Switch on **Exact Solids** in the kernel menu of the status bar.
2. Make the cut, or click an existing one in the history.
3. In the right panel tick **Keep the removed material**. It is under **Operation**.

For example: draw a box, sketch a circle on its top face, choose {{ui:Cut}}, set **End** to **Blind (a depth)** with 10 mm and tick the box. You get the holed box and a second body, the 10 mm plug. Change the depth to 5 mm and the plug becomes 5 mm long.

- The body is named after the cut, "Extrude2, removed", and is drawn in its own color. It is listed with the other bodies, where you can rename it, hide it or mark it as a [reference body](topic:bodies).
- It follows the cut: change the depth, the sketch or the direction and the kept body changes with it. Untick the box, or delete the cut, and it goes away. Both are undo steps.
- A cut through several bodies keeps one piece for each body it cuts: "Extrude3, removed", "Extrude3, removed (2)".
- It is a body like any other. It counts in volume and mass and is written by the exports (mark it as a reference body to leave it out), and later features work on it too: a later cut through it cuts it, and a later boss that touches it joins it.
- A pattern or a mirror of the cut repeats the cut only; it keeps nothing extra.
- The tick is on Extrude cut, Revolve cut and [Combine](topic:bodies) with the Cut operation.
- A part with the tick is saved as a newer file version (73), which older versions of PartCraft refuse with a message. Keep the removed material is new in 0.15 and is in the lab.
- With Exact Solids off, a part that already has the tick is still cut, and the cut shows a warning that the removed piece is not kept.

## Pull or push a whole face

To make a face stand out further or sink in, you don't need to draw its outline. Click the flat face, then in the right panel:

- {{ui:Extrude from it}} pulls the face out: PartCraft adds a sketch on the face holding its outline (holes in the face stay holes) and an Extrude of 10 mm.
- {{ui:Cut into it}} pushes the face in: the same sketch and a Cut halfway into the part.

Both are one step: {{key:Mod+Z}} takes away the sketch and the feature together. The new feature is selected, so type a number straight away and press {{key:Enter}} for its depth. The outline is copied as fixed lines and arcs: it does not follow later changes to the face. If part of the outline can't be copied (a free-form curve), the sketch opens instead with what could be copied; finish it, then choose {{ui:Exit}} and {{ui:Extrude}} or {{ui:Cut}}.

## From edges you pick

You can also start from edges instead of a face (0.16, in the lab). Shift-click the edges on the part (a pocket's rim, a hole's rim, a run of edges along a side). In the right panel a line says what they will make, and two buttons sit under it: {{ui:Extrude from these edges}} and {{ui:Revolve from these edges}}.

- **"These n edges close a flat loop: a solid."** PartCraft adds a sketch holding those edges and an Extrude of 10 mm (or a Revolve) in one step, so {{key:Mod+Z}} takes away both. Type a number at once for the depth. The sketch is on the flat face all the edges border when there is one; the copies follow the part, so when the pocket is made wider the boss follows. Inner loops stay holes: a picked outer rim and inner rim make a ring.
- **"… lie in one plane but do not close: a surface."** and **"… do not lie in one plane: a surface."** The edges go to Surfaces as one curve and a surface stands on it, 10 mm along the plane's normal (for edges that are not flat, along the mean direction of the faces they border). Surfaces keeps its own undo list: one {{ui:Undo}} there takes out the curve and the surface together, and the part's own history gains no step. The edges must join end to end; if they make more than one curve, nothing is made and the status line says so.
- **Revolve** turns the loop about one straight edge among the picked ones, when exactly one straight edge is not needed to close the loop. With none, the sketch is made, the Revolve opens, and the status line asks you to choose the axis.
- If no flat face is shared, the sketch plane is fixed in space where the edges are and does not follow later changes; the status line says so. An edge PartCraft cannot copy into a sketch opens the sketch so you can finish it.

Not built: an Extrude that cuts from edges, and picked edges that join several separate curves. The buttons are not shown for a part opened as a mesh of triangles (no named edges).

## Profiles with islands

A sketch can hold several closed loops. Loops side by side become separate bosses (or cuts); a loop inside another becomes a hole through the boss. For example, a rectangle with two circles inside extrudes as a plate with two holes.

To use only some loops, pick them with **Regions** (above); another feature can use the other loops of the same sketch.

## A drawing you can swap

Once the part has a [picture parameter](topic:parameters#picture-parameters), an Extrude or a cut shows **Source** in the right panel. Choose **Picture: name** and the chosen drawing is built in place of the sketch's shapes, fitted into the box around them. New in 0.15, in the lab.

## Edit it later

- Click "Extrude1" in the history to bring back its settings.
- Double-click its sketch (indented under it) to open the sketch; close it to rebuild.
- See [Change a part through its history](topic:edit-history) for suppressing, rolling back, reordering and deleting.

## Common messages

| Message | What to do |
|---|---|
| "The sketch has no closed profile to extrude." | The sketch has no closed loop of solid lines. Close the gaps, or switch construction lines back with {{key:Q}} |
| "The profile is open: an end at (x, y) is not joined to anything." | Open the sketch and join that end to the next line, or tick **Thin wall** to make a wall along the open lines |
| "The taper is too large for this outline at this depth…" | Use a smaller taper angle or depth |
| "A picked edge of the taper … is no longer in the sketch…" | Pick the edges again, or set **Taper applies to** to **All edges** |
| "A leaning edge and the edge next to it no longer meet…" | Pick that edge too, use a smaller angle, or choose **All edges** |
| "A taper on picked edges does not go with a twist…" | Set **Twist** to 0 or choose **All edges** |
| "A taper on picked edges is built by the default kernel only…" | Choose **All edges**, or build the part with the default kernel |
| "A twist works with a blind or a mid-plane depth…" | Set **End** to **Blind** or **Mid-plane**, or set **Twist** to 0 |
| "A twist is not built with stencil text bars…" | A twisted cut through [stencil lettering](topic:sketch-text): set the bar height to 0 |
| "The direction lies in the sketch plane…" | Pick a line that leans out of the sketch plane by more than 1°, or set **Direction** to **Square to the sketch** |
| "A direction other than square to the sketch does not go with a twist (or a taper)…" | Set the twist or taper to 0, or **Direction** to **Square to the sketch** |
| "Along a line, Up to the next face needs a flat face…" | The first face in the way is curved: use **Up to a face** with a flat face, or **Blind** |
| "The wall is too thick for this outline…" | Use a smaller **Thickness**, or choose the other **Side** |
| "There is nothing to cut yet." | A cut needs a solid to cut. Make a boss first |
| "Nothing is left of the part after this." | The cut removed everything. Check its size and direction |

More in [Troubleshooting](topic:troubleshooting).
