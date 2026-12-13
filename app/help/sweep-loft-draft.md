---
title: Sweep, pipe, loft and draft
summary: Sweep a closed profile along a sketched path, make a round pipe with bends and a wall in one step, and loft through sections on different planes with Exact Solids, and add draft to faces; with the options, the results, and the messages.
section: tasks
order: 80
keywords: twist, twisted sweep, end scale, sweep, swept boss, swept cut, pipe, tube, tubing, handrail, brake line, tube frame, bend radius, wall thickness, hollow, capped ends, path, loft, lofted boss, blend sections, ruled, draft, draft angle, taper faces, neutral plane, pull direction, molding
---

:::note
**Sweep, Pipe and Loft need Exact Solids.** Switch it on in the kernel menu of the status bar (the chip that reads **Mesh kernel**); the Exact Solids add-on's own help says what is exact. With it off, choosing Sweep, Pipe or Loft says so and adds nothing, and a part that already has one keeps it in the history, left out of the solid. **Draft** needs no add-on: the mesh kernel builds it on flat faces, cylinders and cones.
:::

All of these are in the Features group's {{ui:More}} menu (see [The mesh kernel](topic:solid-kernels)). Each can join material, cut it, keep only the overlap (**Intersect**) or make a **New body** (sweep and loft: **Operation** in the panel).

## Sweep

A sweep moves a closed profile along a path: handles, rails, moldings. (For a round tube use **Pipe**, below, which needs no profile sketch.) (A sweep can follow a Helix too: see [Helix and Coil](topic:helix-and-coil), Sweeping along a helix. Twist and End scale do not apply there.)

1. Draw the **path** in one sketch: lines and arcs joined end to end, all in that sketch's plane.
2. Draw the **profile** in another sketch whose plane passes through one end of the path and is square to it, for example a circle on the top plane at the start of a path drawn on the front plane.
3. Select the profile sketch and choose {{ui:More}}, then {{ui:Sweep}}. The most recent other sketch becomes the path.

In the panel:

| Setting | What it does |
|---|---|
| **Path** | Tick the sketches that make the path (several sketches join end to end) |
| **Operation** | Join, cut, keep the overlap, or make a new body |
| **End scale** | The size of the profile at the end of the path, 1 = unchanged; it changes evenly along the path, about the path |
| **Twist (°)** | The profile turns evenly about the path, from 0° at the start to this angle at the end, counterclockwise seen looking back along the path; −3600° to 3600°, or `=` and a parameter name |

Sharp corners between straight pieces of the path are mitered. A circle of radius 5 swept along a 100 mm line measures 2500π mm³; along a quarter arc of radius 50 it measures 625π² mm³ to within 0.001 mm³ (a bent sweep is a fitted surface).

With an **End scale** other than 1 or a **Twist**, the sides are spline surfaces fitted through copies of the profile placed along the path, so they are approximate. Lines and arcs of the path must run into each other without a sharp corner, and the profile, at its largest, must be smaller than the radius of every bend. A part with a twisted sweep is saved as a newer file version, which older versions of PartCraft refuse with a message. **Twist**, and an **End scale** other than 1, are new in 0.14 and are in the lab.

**Not built:** an **End scale** or a **Twist** on a path with sharp corners, the **Fixed** and **Along a guide curve** orientations, a path along model edges, a closed path, a spline or full-circle path, and a path that leaves its plane. (Springs of wire are a [Coil](topic:helix-and-coil).) A sweep set to one of these stays in the history; the part is then built on the mesh kernel without it, and the status bar says why.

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

**Not built:** guide rails, and a point or a face of the part as a section.

## Draft

Draft tilts faces so a part comes out of a mold.

1. Choose {{ui:More}}, then {{ui:Draft}} (or {{key:Shift}}+click faces first). With nothing picked you are in pick mode: click each face to tilt, then {{ui:Done}}.
2. Set **Angle (°)**, the **Neutral plane** (where the faces keep their size) and the **Pull direction** (the neutral plane's normal by default). Tick **Tangent chain** to take every wall that meets a picked face smoothly (a flat wall, a rounded corner, the next wall) in one pick.
3. With the Draft selected in the tree, an arrow stands on its first drafted face with the angle beside it. Drag it out to lean the wall out, in to lean it in; the angle moves in steps of 0.5° (hold {{key:Shift}} or {{key:Alt}} to move freely), and the part follows while you drag. Release to keep it, {{key:Esc}} puts it back. Type a number in the box beside the arrow and press {{key:Enter}} for an exact value.

A positive angle leans the face inward along the pull and removes material; a negative one adds it. The neutral plane starts as the Top plane. Flat faces, cylinders and cones can be drafted. A cylinder or cone whose axis runs along the pull becomes a cone leaning the angle you set (a cone is set to that angle, not changed by it); each point of the wall moves sideways by its height above the neutral plane × tan(angle), and the cap or floor next to it follows the new rim. A Ø30 × 40 boss drafted 5° about the plate top is 30 − 2·40·tan 5° = 23.00 mm across at the top; −5° makes it 37.00 mm. On a hole or a pocket wall the same angle narrows it going away from the neutral plane. A wall whose axis is not along the pull, a sphere, a torus, a freeform face, or an angle so large that the wall would cross its own axis is refused, naming the face. The four sides of a 100 × 100 × 50 block drafted 5° about its bottom become a frustum of exactly h/3·(a² + b² + ab), with b = a − 2h·tan 5°.

## Messages

| Message | What to do |
|---|---|
| "Sweep needs Exact Solids. …" / "Pipe needs Exact Solids. …" / "Loft needs Exact Solids. …" | Switch Exact Solids on in the kernel menu of the status bar |
| "The profile's plane has to pass through one end of the path …" | Move the profile sketch to the start (or end) of the path |
| "A bend radius of … mm does not fit: leg … of the path is … mm long. …" | Type the radius the message offers or less, or lengthen that leg |
| "A bend radius of … mm is too tight …" | Use more than half the outside diameter, or 0 |
| "A wall of … mm leaves no bore …" | Make the wall thinner than half the diameter, or 0 for a solid rod |
| "The path has a gap: its curves do not join end to end …" | Join the path's curves; in separate sketches their ends must meet exactly |
| "A sweep that twists or changes size needs a path without sharp corners." | Join the path's lines with tangent arcs, or set **Twist** to 0 and **End scale** to 1 |
| "A loft section needs exactly one closed loop" | Split the sketch, or remove the extra loop |
| "… cannot be drafted about this neutral plane …" | The face is parallel to the neutral plane or does not meet it |
| "Draft: this face cannot be drafted: only flat faces, cylinders and cones can be." | A picked face is freeform. Remove it |
| "… is a sphere or a torus, which cannot be drafted …" | Remove that face from the pick |
| "… is round but its axis is not along the pull direction …" | Set the pull direction along the cylinder's axis, or remove the face |
| "… the wall would cross its own axis before its far end …" | Use a smaller angle |

:::note
Not built yet: thin-wall and surface sweeps, loft guide rails and end tangency, draft on freeform and spherical faces. With Exact Solids on, a draft of a cylinder or cone, or one with Tangent chain, is built on the mesh kernel (the part falls back to it for that step). See [What is not built yet](topic:not-built-yet).
:::
