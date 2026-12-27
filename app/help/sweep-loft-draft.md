---
title: Sweep, pipe, loft and draft
summary: Sweep a closed profile along a sketched path, make a round pipe with bends and a wall in one step, and loft through sections on different planes with Exact Solids, and add draft to faces; with the options, the results, and the messages.
section: tasks
order: 80
keywords: fixed up, spiral, spline path, closed path, 3D path, orientation, level profile, handrail trim, guide curve, guide rail, loft tangent, loft end condition, square end, twist, twisted sweep, end scale, sweep, swept boss, swept cut, pipe, tube, tubing, handrail, brake line, tube frame, bend radius, wall thickness, hollow, capped ends, path, loft, lofted boss, blend sections, ruled, self-crossing section, crosses itself, figure eight, twisted loft, draft, draft angle, taper faces, neutral plane, pull direction, molding, undercut, fill under round sides
---

:::note
**Sweep, Pipe and Loft need Exact Solids.** Switch it on in the kernel menu of the status bar (the chip that reads **Mesh kernel**); the Exact Solids add-on's own help says what is exact. With it off, choosing Sweep, Pipe or Loft says so and adds nothing, and a part that already has one keeps it in the history, left out of the solid. **Draft** needs no add-on: the mesh kernel tilts flat faces, cylinders and cones, and fills under round sides.
:::

All of these are in the Features group's {{ui:More}} menu (see [The mesh kernel](topic:solid-kernels)). Each can join material, cut it, keep only the overlap (**Intersect**) or make a **New body** (sweep and loft: **Operation** in the panel).

## Sweep

A sweep moves a closed profile along a path: handles, rails, moldings. (For a round tube use **Pipe**, below, which needs no profile sketch.) (A sweep can follow a Helix too: see [Helix and Coil](topic:helix-and-coil), Sweeping along a helix. Twist and End scale do not apply there; **Fixed up** and a guide curve do, see below.)

1. Draw the **path**: lines, arcs, circles and splines joined end to end. It can be one sketch, or several sketches on different planes whose curves meet end to end, so the path can leave its plane. It can be open or closed.
2. Draw the **profile** in another sketch whose plane passes through one end of the path, for example a circle on the top plane at the start of a path drawn on the front plane. On a closed path, draw it anywhere the path crosses the profile's plane. The profile is carried as drawn, so a profile drawn square to the path gives the true cross section.
3. Select the profile sketch and choose {{ui:More}}, then {{ui:Sweep}}. The most recent other sketch becomes the path.

In the panel:

| Setting | What it does |
|---|---|
| **Path** | Tick the sketches and Surfaces curves (3D splines) that make the path; they join end to end. {{ui:Pick model edges}} adds edges of the part |
| **Orientation** | How the profile is held along the path, see below |
| **Operation** | Join, cut, keep the overlap, or make a new body |
| **End scale** | The size of the profile at the end of the path, 1 = unchanged; it changes evenly along the path, about the path |
| **Twist (°)** | The profile turns evenly about the path, from 0° at the start to this angle at the end, counterclockwise seen looking back along the path; −3600° to 3600°, or `=` and a parameter name |

Sharp corners of the path are mitered. A circle of radius 5 swept along a 100 mm line measures 2500π mm³; along a quarter arc of radius 50 it measures 625π² mm³ to within 0.001 mm³.

### Splines, closed paths and paths in space

Splines, closed paths, paths in space and the Fixed up and guide choices described here are new in 0.16 and are in the lab.

A closed path (a circle, or a rectangle with rounded corners) makes a ring: one body with no end faces. A closed path takes no **End scale**, and only whole turns of **Twist**, because its two ends have to meet.

Straight pieces and arcs that need no turning are exact. Splines, and any piece where the profile has to roll, twist or change size, are spline surfaces fitted through copies of the profile placed along the path, so they are approximate.

| Orientation | The profile |
|---|---|
| **Follow the path (least turning)** | Turns with the path and never rolls on its own. In a closed path in space, what is left over is spread along the whole loop so the ends meet |
| **Frenet** | On a path in space this is the same as least turning |
| **Fixed (sections stay parallel)** | Stays parallel to how you drew it. The path may not turn back on it |
| **Fixed up (stays level)** | Its sideways direction stays square to the **Up direction** (Y, the Top plane's normal, to start with): a stair rail or a spiral ramp stays level. The path may not run straight up or down |
| **Along a guide curve** | Leans toward the **Guide sketch** all the way along |

With **Fixed up** or a guide curve, a Helix path is built by Exact Solids too: draw the profile where the Helix starts.

**Self-hit check.** When the path bends or corners more sharply than the profile is wide, or two stretches of the sweep run into each other, the sweep is not built. The message says how far along the path and at which point, and a red ring marks the place.

With an **End scale** other than 1 or a **Twist**, the sides are fitted too; on a path with sharp corners the corners stay mitered. A part with a twisted sweep, or with a Surfaces curve in its path, is saved as a newer file version, which older versions of PartCraft refuse with a message.

**Not built:** thin-wall and surface sweeps, a guide curve that also sets the size of the profile, and two guide curves. Model edges that are splines or ellipses cannot be part of a path. (Springs of wire are a [Coil](topic:helix-and-coil).)

### Try it: a level spiral ramp

1. Switch **Exact Solids** on in the kernel menu of the status bar.
2. Start a sketch on the Front plane. Draw a rectangle from x 24, y −2 to x 36, y 2 (12 mm wide, 4 mm thick). Leave the sketch.
3. Choose {{ui:Helix}}. Set **Axis** to the Y axis, **Radius** 30, **Pitch** 20 and **Turns** 2.
4. With the Helix selected, choose {{ui:More}}, then {{ui:Sweep}}. The rectangle is the profile and the Helix is the path.
5. Set **Orientation** to **Fixed up (stays level)**. The strip stays level across its width all the way up, from y −2 at the bottom to y 42 at the top. {{ui:Mass properties}} gives a volume close to 18,096 mm³ (the 48 mm² section times two turns round a 30 mm radius).

## Pipe

A pipe is a round tube along a path, in one step: handrails, brake lines, bent tube frames. You draw only the path. It is new in 0.14 and is in the lab.

1. Draw the **path**: lines and arcs joined end to end. Leave the corners sharp. It can be one sketch, or several sketches on different planes whose lines meet end to end, so the path can leave its plane. A circle or a closed loop makes a ring pipe with no ends, and a spline is followed smoothly. Or pick model edges (straight edges, circles and arcs), described below.
2. Choose {{ui:More}}, then {{ui:Pipe}} (in a ribbon layout, {{ui:Pipe}} is also on the {{ui:Features}} tab, beside {{ui:Sweep}}). Model edges you have picked, else the selected sketch, else the most recent sketch with lines, arcs, circles or splines, becomes the path.
3. In the panel set the sizes.

| Setting | What it does |
|---|---|
| **Operation** | Join, cut, keep the overlap, or make a new body |
| **Outside diameter (mm)** | The diameter of the tube |
| **Wall (mm, 0 = solid)** | The wall thickness; 0 makes a solid rod. It has to be less than half the diameter |
| **Bend radius (mm, 0 = mitered)** | Every corner between two lines is rounded with this radius, measured to the center line. It has to be more than half the diameter. 0 leaves the corner mitered, as Sweep does. Arcs you drew stay as drawn. Each corner is rounded in the plane of its two lines, so a corner out of the sketch plane bends the right way. In space and in a closed loop 0 is refused (there is no mitered corner there) |
| **Closed ends** | For a pipe with a wall: each end is closed with a disc as thick as the wall. Greyed while the wall is 0 |
| **Path** | Tick the sketches that make the path. {{ui:Pick model edges}} adds the edge you click next to the path; {{ui:Remove}} takes one out |

Each number can be `=` and a parameter name. The pipe rebuilds when you change a number or the path sketch.

The panel shows the length of the **Center line** and the angle of each bend. Two 100 mm lines at a right angle with a 30 mm bend radius have a center line of 2 × 70 + 30 × π/2 = 187.124 mm.

The volume of a solid pipe is the circle's area times the center line; with a wall, the ring's area times the center line. A bend is a fitted surface, so a bent pipe's volume is close to that figure, not exact to the last digit.

When a radius is too large for the path, the feature is not built and says which straight piece (leg) is too short and the largest radius that fits.

### Try it: a bent rail

1. Switch **Exact Solids** on in the kernel menu of the status bar.
2. Start a sketch on the Front plane. Draw a 100 mm line straight up from the origin, then a 100 mm line to the right from its top end. Leave the sketch.
3. Choose {{ui:More}}, then {{ui:Pipe}}.
4. Set **Outside diameter** to 20 and **Bend radius** to 30. **Center line** reads 187.124 mm and **Bends** reads 90°.
5. Set **Wall** to 2. The rod becomes a tube; {{ui:Mass properties}} gives a volume of about 21,164 mm³.
6. Type 150 for **Bend radius**. The message says leg 1 is 100 mm long and the largest radius that fits is 100 mm. Type 30 again.

### A path in space, a ring, a spline, model edges

- **Out of one plane.** Draw each leg in its own sketch (on the Front plane, the Top plane, a plane through a face, and so on) so that the end of one leg is the start of the next. Tick all of them under **Path**. Each corner is rounded with the bend radius in the plane of the two legs.
- **Circles and closed loops.** A circle, or lines and arcs that come back to their start, make a ring pipe with no ends: **Closed ends** does not apply, and the panel says it is a closed loop. A circle of radius 50 mm with a 10 mm pipe has a volume of 2π × 50 × π × 5² = 24,674 mm³.
- **Splines.** A spline is followed along its length. It has to meet a line or arc next to it smoothly (no corner), and may not curve tighter than the pipe is thick; the message says which piece. A spline in a plane other than the Front, Top or Right plane is built to about 1 part in 10,000, not to the last digit.
- **Model edges.** Click {{ui:Pick model edges}}, then click edges of a body: straight edges, circles and arcs. They join end to end like sketch lines, so the rim of a block or the circular edge of a cylinder becomes a ring pipe. Other edges (splines, ellipses) are refused with the reason; draw a sketch curve instead.
- **A path that crosses itself.** If two parts of the path that are not neighbors cross, or run closer than the diameter, the pipe is not built and the message says where along the path (measured from its start), so you can move one of them.

**Not built:** a mitered corner (bend radius 0) outside one plane or in a closed loop, a table of bends, fittings, and edges that are splines or ellipses. Very long paths have not been tried. A part with a pipe is saved as a newer file version, which older versions of PartCraft refuse with a message.

## Loft

A loft blends through two or more sections on different planes.

1. Draw each section in its own sketch (one closed loop each), on base planes, reference planes (see [Reference planes, axes and points](topic:reference-geometry)) or faces.
2. Choose {{ui:More}}, then {{ui:Loft}}. Every unused one-loop sketch becomes a section, in history order.

The panel lists the sections in order (**Up** reorders, **Remove** drops one); **Add a sketch** adds another. **Ruled** makes straight sides between sections instead of a smooth blend. Between two squares, both are the same frustum (a 40 mm square to a 20 mm square over 30 mm: 28000 mm³). A smooth loft through three or more sections is a fitted surface.

A circle beside a section with sides (a square to a circle) is cut level with that section's corners. Straight-sided sections with different numbers of sides (a square to a triangle) get a warning: their edges are split so the corners match, and the side faces may twist. Sections with the same number of sides, drawn from matching corners, loft cleanest.

A section whose outline crosses or touches itself (a figure eight, or two outlines that overlap) is refused: the Loft step says **Section 2 crosses itself**, with the sketch's name and the X and Y of the place, and a red ring marks it on the sketch. Fix the outline and the loft builds. Splines and ellipses are checked as fine polylines, so a place on a curve is close, not exact.

If two neighboring sections cross each other in between, as a twisted band does (corners joined in the wrong order, or a half turn), the message names the pair and the ring marks the place. This is checked when a loft fails to build, and also when two flat, parallel sections have the same number of sides and the loft is **Ruled** or has two sections.

### Guide curves

A guide curve steers the side of a loft between its sections: a bow, a waist, a swept-back edge.

1. Draw the guide in its own sketch, on a plane that passes through the same spot of every section, for example through one corner of each square. Lines, arcs, splines and chains of them work. It runs from the first section to the last.
2. In the Loft panel, under **Guide rails**, tick the sketch.

The guide must touch every section within 0.01 mm. A guide along a corner moves that corner line, and the two sides that meet there follow it. A guide along the middle of a side divides the side there, and both halves follow it. The other corners stay as they were. Each separate chain in a sketch is a guide of its own. The panel says how closely the sides follow the guides.

The sections need the same number of sides (a circle beside a square is cut to match). A model edge cannot be a guide here: draw the curve in a sketch.

### Start and end: free, square or tangent

In the Loft panel set **Start** and **End**:

| Choice | How the loft leaves (or arrives at) that section |
|---|---|
| **Free** | No condition |
| **Square to the section** | Straight out from the section's plane |
| **Tangent to the faces** | Runs on smoothly from the faces of the part beside the section, with no crease: draw the section on the outline of an extruded neck, for example |

**Strength** (0.05 to 10, 1 to start with) sets how far the condition reaches before the loft turns towards the other section. A guide on the same end has to set off the same way (within 0.5°). **Tangent** matches the slope, not the curvature. **Ruled** cannot be combined with guide curves or an end condition.

**Not built:** a point or a face of the part as a section, model edges as guide curves, and curvature-continuous ends.

## Draft

Draft tilts faces so a part comes out of a mold.

1. Choose {{ui:More}}, then {{ui:Draft}} (or {{key:Shift}}+click faces first). With nothing picked you are in pick mode: click each face to tilt, then {{ui:Done}}.
2. Set **Angle (°)**, the **Neutral plane** (where the faces keep their size) and the **Pull direction** (the neutral plane's normal by default). Tick **Tangent chain** to take every wall that meets a picked face smoothly (a flat wall, a rounded corner, the next wall) in one pick.
3. With the Draft selected in the tree, an arrow stands on its first drafted face with the angle beside it. Drag it out to lean the wall out, in to lean it in; the angle moves in steps of 0.5° (hold {{key:Shift}} or {{key:Alt}} to move freely), and the part follows while you drag. Release to keep it, {{key:Esc}} puts it back. Type a number in the box beside the arrow and press {{key:Enter}} for an exact value.

**Type** starts as **Neutral plane**, which tilts the picked faces about the neutral plane; the other type, **Fill under round sides**, is described below. A positive angle leans the face inward along the pull and removes material; a negative one adds it. The neutral plane starts as the Top plane. Flat faces, cylinders and cones can be drafted. A cylinder or cone whose axis runs along the pull becomes a cone leaning the angle you set (a cone is set to that angle, not changed by it); each point of the wall moves sideways by its height above the neutral plane × tan(angle), and the cap or floor next to it follows the new rim. A Ø30 × 40 boss drafted 5° about the plate top is 30 − 2·40·tan 5° = 23.00 mm across at the top; −5° makes it 37.00 mm. On a hole or a pocket wall the same angle narrows it going away from the neutral plane. A wall whose axis is not along the pull, a sphere, a torus, a freeform face, or an angle so large that the wall would cross its own axis is refused, naming the face. The four sides of a 100 × 100 × 50 block drafted 5° about its bottom become a frustum of exactly h/3·(a² + b² + ab), with b = a − 2h·tan 5°.

### Fill under round sides

For a round side that lies across the pull direction, such as a cylinder on its side, set **Type** to **Fill under round sides**. Below the line where such a side reaches the angle it would hang in the mold. The Draft fills that room with walls that touch the side along that line and run down to the neutral plane at the angle. It only adds material, and only above the neutral plane. It takes cylinders and cones in any position, spheres, and rings whose axis is the pull direction. A flat end of a cylinder, a cone or part of a ring that does not face down is left as it is. Under an upright end the fill stops at it and becomes part of that face, and so it does at a flat cut down a sphere or an upright side; under an end that faces partly up, the fill runs down from its lower edge with a wall of its own at the angle. Under an end that faces down, such as the lower end of a tilted cylinder, the fill runs on, so that end releases too. A rounded or chamfered end is filled up to the flat face past it, and a side that runs into a wall through a rounded or chamfered root is filled as far as the wall. A Ø20 cylinder lying with its axis 15 mm above the neutral plane, filled at 5°, is 2 · (10 + 15·sin 5°) ÷ cos 5° = 22.70 mm wide at the neutral plane.

What the side goes round stays open: a bore along it and a pocket from above. A hole or a slot that is seen right through along the pull goes on down through the fill to the neutral plane. A flat or a lengthwise groove, such as a keyway, cut into the underside is filled; a groove turned round the side stays unless its floor is picked too. Holes and pockets of other features that open downward into the room under the side are filled, and the fill covers the mouth of a bore that opens in an end facing down, so make those after the Draft. A hole or a slot cut in from the side whose mouth the fill would cover is refused, and so is a cut that would leave the fill in pieces: add the Draft first and cut them afterwards. A hole centred at the widest part of the side, clear of its ends, is not refused: it is cut on down to the neutral plane as a slot. One centred higher that still reaches into the fill can be refused.

A flat or freeform face, the inside of a hole or a pocket, a ring on another axis, a pull direction that is not square to the neutral plane, an angle of zero or less, and a side with nothing left to fill are refused in words. There is no drag arrow for this type: type the angle in the panel.

## Messages

| Message | What to do |
|---|---|
| "Sweep needs Exact Solids. …" / "Pipe needs Exact Solids. …" / "Loft needs Exact Solids. …" | Switch Exact Solids on in the kernel menu of the status bar |
| "The profile's plane has to pass through one end of the path …" | Move the profile sketch to the start (or end) of the path |
| "A bend radius of … mm does not fit: leg … of the path is … mm long. …" | Type the radius the message offers or less, or lengthen that leg |
| "A bend radius of … mm is too tight …" | Use more than half the outside diameter, or 0 |
| "A wall of … mm leaves no bore …" | Make the wall thinner than half the diameter, or 0 for a solid rod |
| "The path has a gap: its curves do not join end to end …" | Join the path's curves; in separate sketches their ends must meet exactly |
| "The profile runs into itself at a tight bend or corner, … mm along the path …" | Use a smaller profile or a gentler bend at the ringed place |
| "Two stretches of the sweep run into each other …" | Move the path apart there, or use a smaller profile |
| "The profile's plane has to cross the closed path …" | Draw the profile where the path crosses its plane |
| "A closed path takes no End scale, and only whole turns of Twist …" | Set **End scale** to 1 and **Twist** to 0 or a multiple of 360 |
| "The path runs straight along the up direction …" | Choose another **Up direction**, or **Follow the path** |
| "A loft section needs exactly one closed loop" | Split the sketch, or remove the extra loop |
| "Guide … misses section … by … mm." | Move the guide's end or the point where it passes so it lies on that section's outline |
| "Guide … leaves section … at …° to the square or tangent end …" | Start the guide in the direction the end asks for, or set that end to **Free** |
| "A tangent end needs a face of the part beside section …" | Draw the section on the outline of a face, or use **Square to the section** |
| "… cannot be drafted about this neutral plane …" | The face is parallel to the neutral plane or does not meet it |
| "Draft: this face cannot be drafted: only flat faces, cylinders and cones can be." | A picked face is freeform. Remove it |
| "… is a sphere or a torus, which cannot be drafted …" | Remove that face from the pick, or set **Type** to **Fill under round sides** (a ring's axis has to run along the pull) |
| "… is round but its axis is not along the pull direction …" | Set the pull direction along the cylinder's axis, set **Type** to **Fill under round sides**, or remove the face |
| "… the wall would cross its own axis before its far end …" | Use a smaller angle |
| "… is flat: Fill under round sides is for round sides. …" | Set **Type** to **Neutral plane** for a flat face |
| "Fill under round sides needs a pull direction square to the neutral plane." | Pull along the neutral plane's normal, or choose another neutral plane |
| "Nothing under … needs filling above the neutral plane." | The side already reaches the angle there, or it lies below the neutral plane |
| "A hole or a slot cut through … would leave the fill in pieces …" / "… would be closed by the fill …" | Add the Draft before that hole or slot, and cut it afterwards |

:::note
Not built yet: thin-wall and surface sweeps, curvature-continuous loft ends, draft on freeform faces, and tilting a spherical face about the neutral plane. With Exact Solids on, a draft of a cylinder or cone, one with Tangent chain, or one that fills under round sides is built on the mesh kernel (the part falls back to it for that step). See [What is not built yet](topic:not-built-yet).
:::
