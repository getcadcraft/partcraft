---
title: Sweep, pipe, loft and draft
summary: Sweep a closed profile along a sketched path, make a round pipe with bends and a wall in one step, and loft through sections on different planes with Exact Solids, and add draft to faces; with the options, the results, and the messages.
section: tasks
order: 80
keywords: matching points, loft twist, start point, which corner goes with which, 3D sketch section, loft a 3D loop, closed loft, ring, periodic loft, curvature continuous, G2, profile position, pick sketch curves, part of a sketch, sketch curves as a path, whole chain, centerline, loft along a curve, loft path, taper angle sweep, fixed up, spiral, spline path, closed path, 3D path, orientation, level profile, handrail trim, guide curve, guide rail, loft tangent, loft end condition, square end, twist, twisted sweep, end scale, sweep, swept boss, swept cut, pipe, tube, tubing, handrail, brake line, tube frame, bend radius, wall thickness, hollow, capped ends, path, loft, lofted boss, blend sections, ruled, self-crossing section, crosses itself, figure eight, twisted loft, draft, draft angle, taper faces, neutral plane, pull direction, molding, parting plane, parting line, fixed edges, hinge edge, mold draft, draft every wall, undercut, fill under round sides
---

:::note
**Sweep, Pipe and Loft need Exact Solids.** Switch it on in the kernel menu of the status bar (the chip that reads **Mesh kernel**); the Exact Solids add-on's own help says what is exact. With it off, choosing Sweep, Pipe or Loft says so and adds nothing, and a part that already has one keeps it in the history, left out of the solid. **Draft** needs no add-on: the mesh kernel tilts flat faces, cylinders and cones, and fills under round sides.
:::

A **surface** (not a solid) can also run down to a point, by a loft or a sweep in the Surfaces workspace: see [A loft or a sweep that ends in a point](topic:nurbs-surfaces#a-loft-or-a-sweep-that-ends-in-a-point).

All of these are in the Features group's {{ui:More}} menu (see [The mesh kernel](topic:solid-kernels)). Each can join material, cut it, keep only the overlap (**Intersect**) or make a **New body** (sweep and loft: **Operation** in the panel).

## Sweep

A sweep moves a closed profile along a path: handles, rails, moldings. (For a round tube use **Pipe**, below, which needs no profile sketch.) (A sweep can follow a Helix too: see [Helix and Coil](topic:helix-and-coil), Sweeping along a helix. Twist and End scale do not apply there; **Fixed up** and a guide curve do, see below.)

A path of straight lines in space can also be one [3D sketch](topic:sketch-3d).

To move a whole cutting tool along a path instead of a drawn profile, with the round ends a cutter leaves, use [Tool groove](topic:tool-groove).

1. Draw the **path**: lines, arcs, circles and splines joined end to end. It can be one sketch, or several sketches on different planes whose curves meet end to end, so the path can leave its plane. It can be open or closed.
2. Draw the **profile** in another sketch whose plane passes through one end of the path, for example a circle on the top plane at the start of a path drawn on the front plane. On a closed path, draw it anywhere the path crosses the profile's plane. The profile is carried as drawn, so a profile drawn square to the path gives the true cross section.
3. Select the profile sketch and choose {{ui:More}}, then {{ui:Sweep}}. The most recent other sketch becomes the path. A path can also be part of a sketch: [Part of a sketch as the path](topic:sweep-loft-draft#part-of-a-sketch-as-the-path).

In the panel:

| Setting | What it does |
|---|---|
| **Profile position** | **Where it is drawn** (the profile's plane passes through one end of the path), or **At the start of the path** (Exact Solids): the profile sketch may be anywhere. Its origin goes to the start point of the path and it is turned by the smallest turn that stands it square to the path there, so the sketch's X stays as close to its own direction as that allows. On a closed path the start is where the first curve starts. The sketch does not move, so one profile can serve several sweeps |
| **Turn (degrees)** | With **At the start of the path**: turns the profile about the path, from the sketch's X towards its Y |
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

### Taper angle

{{ui:Taper angle (°, + widens)}} in a Sweep's panel makes the body widen or narrow evenly along the path. At a distance *s* along the path the outline is the sketch's outline moved outward by *s* × tan(taper), a true offset, so a square stays a square and a circle a circle. A 20 × 20 square swept 50 mm with 3° ends 25.24 mm wide (20 + 2 × 50 × tan 3°). A negative angle narrows it. Holes in the profile are offset the same way, so they close up as the outline widens. An Extrude's Taper is measured the other way (positive leans in).

At a sharp corner of the path the outline lies in the miter plane, and the faces between the start and a corner can be slightly twisted. Use Taper or End scale, one or the other; Twist works with either. A taper that would shrink the outline to nothing or make it cross itself is refused, with the distance along the path where that happens. A closed path and a Helix path take no taper. The Exact Solids add-on builds it, like every Sweep along a sketched path. A part with a tapered sweep is saved as file version 177, which older versions refuse. New in 0.16, in the lab.

## Part of a sketch as the path

A path does not have to be a whole sketch. Every path field (Sweep **Path** and guide sketch, Pipe **Path**, Loft guide rails and centerline, the **Path** of a path pattern, and the curve of a Deform along a curve) has a button, {{ui:Pick sketch curves}}. In the lab for now.

While the button is on, the sketches that can be used are drawn in the model, and you pick in three ways:

| To take | Do this |
|---|---|
| A run that flows on smoothly | Click one curve. With {{ui:Tangent chain}} ticked (it is at the start, and your choice is remembered on this computer) the curves that run on within 2 degrees come with it, up to the next corner, branch or free end. Untick it to take one curve at a time |
| Everything joined to a curve | Double-click the curve. The chain goes on past corners. Where three or more curves meet at a point it stops, and the status line says where |
| A whole sketch | Click the sketch, or the 3D sketch, in the history tree. The history selection stays where it was |

Click a curve that is already in the path to take it out; with {{key:Shift}} its whole smooth run goes. Press {{key:Esc}}, or the button again, to end picking. The curves of the path are highlighted while the panel is open.

The list under the field says, for each sketch, **all curves** or how many of them are taken, with a cross that removes that item. In the tick list of sketches a part of a sketch shows as a half tick; unticking it removes it. Where a list holds the choice (the guide sketch, the centerline), it names the sketch and the number of curves. Construction curves are taken only when you click them. A curve that you later delete from the sketch leaves the path, and the list says that one is gone. When the picked curves leave a gap or branch, the panel says where.

A 3D sketch can be used for a Sweep path, a Pipe path, a Loft centerline and, as a flat closed loop, a [Loft section](topic:sweep-loft-draft#sections-from-a-3d-sketch). A path pattern runs along lines, arcs and circles only. The developer kernel does not sweep along a listed spline, ellipse or conic.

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

The panel shows the length of the **Center line** and the angle of each bend. Two 100 mm lines at a right angle with a 30 mm bend radius have a center line of 2 × 70 + 30 × π/2 = 187.124 mm. In an assembly, the parts list shows each pipe with its size and this length: see [Pipes in the list](topic:assembly-bom-explode#pipes-in-the-list).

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

A loft blends through two or more sections on different planes. For a ready-made hollow piece from a circle, rectangle or polygon to another, with collars, see the [Adapter](topic:printed-hardware#adapter).

1. Draw each section in its own sketch (one outline each, with [openings](topic:sweep-loft-draft#sections-with-openings) if the loft is to be hollow), on base planes, reference planes (see [Reference planes, axes and points](topic:reference-geometry)) or faces.
2. Choose {{ui:More}}, then {{ui:Loft}}. Every unused sketch with one outline, with or without openings, becomes a section, in history order.

The panel lists the sections in order (**Up** reorders, **Remove** drops one); **Add a sketch** adds another. **Ruled** makes straight sides between sections instead of a smooth blend. Between two squares, both are the same frustum (a 40 mm square to a 20 mm square over 30 mm: 28000 mm³). A smooth loft through three or more sections is a fitted surface.

A circle beside a section with sides (a square to a circle) is cut level with that section's corners. Straight-sided sections with different numbers of sides (a square to a triangle) get a warning: their edges are split so the corners match, and the side faces may twist. Sections with the same number of sides, drawn from matching corners, loft cleanest.

A section whose outline crosses or touches itself (a figure eight, or two outlines that overlap) is refused: the Loft step says **Section 2 crosses itself**, with the sketch's name and the X and Y of the place, and a red ring marks it on the sketch. Fix the outline and the loft builds. Splines and ellipses are checked as fine polylines, so a place on a curve is close, not exact.

If two neighboring sections cross each other in between, as a twisted band does (corners joined in the wrong order, or a half turn), the message names the pair and the ring marks the place. Set which point goes with which with [matching points](topic:sweep-loft-draft#matching-points). This is checked when a loft fails to build, and also when two flat, parallel sections have the same number of sides and the loft is **Ruled** or has two sections.

### Sections with openings

A section may be one outline with openings inside it: a square with a round hole, a flange with two bores. With Exact Solids on, the openings are carried through the loft, and the result is one hollow solid. Openings are new and are in the lab.

- Every section needs the same number of openings. A section with a different number is refused, naming it and both counts.
- The outline is the loop that holds all the others. A loop inside an opening is refused.
- Each opening is paired by position: a hole goes with the nearest hole of the next section, measured from the middle of the outline. The panel reads **n openings carried through**.
- With two or more openings, **Openings** in the panel lists the loop each opening uses in each section, named by where its middle is in the sketch. Choose another loop to swap two. A swap that makes an opening cross another or break the outside wall is refused.
- Each opening is lofted the same way as the outside: ruled or smooth, **Closed**, or along a centerline. Guide curves, **Start** and **End** conditions and matching points shape the outline only.
- A loft to a point cannot carry openings. With **Cut**, the openings are material that stays.
- Faces inside an opening are picked and filleted like any other face or edge.
- A part with such a loft is saved as a newer file version, which older versions of PartCraft refuse with a message.

Try it: on the Top plane draw a 40 mm square with a 16 mm circle in it; on planes 20 and 40 mm above draw two circles each (52 and 18 mm, then 60 and 22 mm). Choose {{ui:Loft}}.

### Matching points

With no help, each section starts at the corner nearest the first section's start corner. **Matching points** say instead which point of each section goes with which. It needs Exact Solids. Matching points are new and are in the lab.

1. In the Loft panel, under **Matching points**, press **Add line**.
2. Click one point on each section in turn; the status bar names the section and its outline is drawn. A corner is taken first, then the middle of a side, then any point of a side. Drag to turn the view while picking; Esc stops and adds nothing.
3. The line appears in the list and in the view, with a square marker on every section. **×** removes it. Drag a marker along its outline to move it; the loft follows when you let go.

How the lines are used:

- The first line sets where every section starts. In a loft with matching lines the start corner rule is not used.
- A point on the side of a section cuts that side in two there.
- The lines must go round every section in the same order; crossing lines are refused.
- Between two neighboring lines every section needs the same number of sides. If not, the message names the two lines, the sections and both numbers: add a line there, with its point on a side of the section that has fewer.
- A circle is cut at the points of the lines, and between them in as many arcs as the other sections have sides there.
- A guide curve may run through the same corners as a line. A guide that joins other corners is refused.
- Matching lines are for the outline of each section. They are not used for surfaces in the Surfaces workspace.

If a sketch is edited so that it no longer has a corner a line uses, or a section is added to the list, the line says **no point** and the loft is marked until you press **Pick again** or remove the line.

Try it: draw a triangle and, on a plane above, a square. Add three lines from the triangle's corners to three corners of the square, then a fourth from the middle of the triangle's third side to the square's last corner.

### Sections from a 3D sketch

A section can also be a **flat closed loop of a [3D sketch](topic:sketch-3d)**: lines, arcs, splines, or a circle, joined end to end and all in one plane. It needs Exact Solids. Arcs and circles stay true arcs and circles. New in 0.17 and in the lab.

- **Add a sketch** lists the 3D sketches that hold exactly one flat closed loop (and nothing else but construction).
- **Pick 3D sketch loop**: click a curve of a 3D sketch in the view and the whole loop it belongs to becomes a section. The button stays on, so click the next loop; press it again or press Esc to stop. One 3D sketch can hold several sections, guide rails and the centerline, as long as no curve is used twice.
- **Guide rails** can be drawn in a 3D sketch too: tick the sketch or use **Pick sketch curves**. A sketch that also holds sections gives the curves they left over. A guide has to touch every section.

The list names the sketch and how many curves the section takes. The loft follows the sketch: if a loop stops being flat or closed, the Loft step is marked and the message says how far out of its plane the loop is (in mm), or where the two loose ends are. Refused too: a loop that crosses itself, three or more curves meeting in one point, and a spline section next to a point section.

Try it: in one 3D sketch draw a square at height 0, a tilted circle 40 mm above it and a line between their middles; loft, pick the square and the circle, then choose the sketch as the **Centerline**.

### Centerline

A centerline is a curve the loft goes along: a bent round bar, a duct that turns a corner, a handle that swings from a square root to a round end. Without it, the loft goes straight from each section toward the next. It needs Exact Solids. The centerline is new in 0.17 and is in the lab.

A loft of **surfaces** can follow a centerline too, in the Surfaces workspace, with curves as its sections: see [Surfaces](topic:nurbs-surfaces#a-loft-along-a-centerline).

{{ui:Pick sketch curves}} takes part of a sketch here too: see [Part of a sketch as the path](topic:sweep-loft-draft#part-of-a-sketch-as-the-path).

1. Draw the curve in a sketch or a [3D sketch](topic:sketch-3d): lines, arcs and splines that run into each other without corners, as one chain with two ends. It has to cross the plane of every section near that section's outline (within twice the outline's size).
2. In the Loft panel choose it under **Centerline**. **Clear centerline** takes it away.

Each section stays exactly where you drew it. Between sections the outlines blend as usual, and in-between copies are put along the curve where it bends, so the side follows the curve and stays straight where the curve is straight. While the panel is open the in-between outlines are drawn faintly. A section drawn at a slant to the curve keeps its slant.

A centerline is not the same as its neighbors. A **guide curve** runs along the surface and pulls one side of the loft; a centerline runs through the middle and carries the whole outline. They can be used together. **Sweep** carries one profile along a path; a loft with a centerline changes from one outline to another on the way.

The loft can follow the curve only when the sections are in the order the curve runs through them. These are refused, naming the place:
- a corner in the curve (round it with an arc), or a closed loop;
- a curve that does not cross a section's plane near its outline;
- a bend with a radius smaller than the outline reaches toward the inside of the bend, which would make the side run into itself;
- a point as a section, or **Ruled**.

A STEP file of a loft with a centerline holds one solid; opened again in PartCraft it comes in as a mesh body.

### Guide curves

A guide curve steers the side of a loft between its sections: a bow, a waist, a swept-back edge.

{{ui:Pick sketch curves}} takes part of a sketch here too: see [Part of a sketch as the path](topic:sweep-loft-draft#part-of-a-sketch-as-the-path).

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
| **Curvature to the faces** | As Tangent, and the loft also starts with the same bend as the faces beside the section, so reflections and zebra stripes run on smoothly. Beside flat faces it starts straight. The panel shows what was measured on the finished faces: the largest angle and the largest curvature difference |

**Strength** (0.05 to 10, 1 to start with) sets how far the condition reaches before the loft turns towards the other section. A guide on the same end has to set off the same way (within 0.5°). **Tangent** matches the slope, not the curvature; **Curvature** matches both. At the same **Strength** the two reach alike. A very large Strength can fold the loft back on itself; it is then refused. A guide curve on a Curvature end must set off the same way, but its own curvature is not forced: the panel shows the difference that results. **Curvature** needs faces with a bend that can be read; a sharp edge of the part running under the section is refused. It cannot be used with a centerline. **Ruled** cannot be combined with guide curves or an end condition.

### Straight through a section

A smooth loft bends freely as it passes a section in the middle. **Straight through** makes it cross that section square to the section's plane, as a pipe passes through a flange. It needs Exact Solids. New in 0.17 and in the lab.

- In the Loft panel, tick **Straight through** on a section in the list. **All inner sections** above the list ticks them all.
- Only inner sections can be ticked: every section but the first and the last (for those use **Start** and **End**). In a **Closed** loft every section is inner. A loft of two sections has none.
- **Strength** (0.1 to 3, 1 to start with) sets how long the loft keeps that direction before it turns on towards the neighbors.
- Only the two stretches beside a ticked section change. The loft still passes through every section.
- It also works on a loft that ends in a point (tick the outlines between the two ends), on sections with openings and with matching points.
- Every point of the section leaves in the same direction at the same rate. Where the neighbors are very different in size, or in a ring, this can pull the sides in or out between sections: try another strength.
- With a guide curve, the guide has to cross the ticked section square (within 0.5°); if it does not, the message names the section and the guide.
- With a **Centerline**, the ticked section's plane has to be square to the curve (within 0.5°).
- Refused, with a message: **Ruled** (the tick is greyed), a section whose plane lies within 10° of the way the loft goes, and a strength at which the sides would fold through themselves.
- A part with a ticked section is saved as a newer file version, which older versions of PartCraft refuse with a message.

In a script or with the assistant, add `"through": true` (and, if you like, `"throughStrength": 2`) to the section's entry in `sections`.

Try it: on three planes 0, 30 and 60 mm up, draw squares of 20, 30 and 14 mm, the middle one on a plane turned 20°. Loft them, then tick **Straight through** on the middle section and try **Strength** 2.

### Closed loft

Tick **Closed** (Exact Solids) and the last section joins the first: a ring with no end faces, smooth all the way round, also where it closes. It needs three or more sketch sections, taken in the order of the list. **Start** and **End** do not apply to a ring and are greyed. A point cannot be a section. With **Ruled** the sides are straight between neighbors. Every guide curve must be a closed curve that touches every section. A centerline cannot be used with **Closed**.

Try it: draw four circles of 10 mm radius on the Front and Right planes, their centers 40 mm out from the Y axis, and loft them in order round the axis with **Closed** ticked. The volume is within 1 percent of a torus, 2 × π² × 40 × 100 = 78,957 mm³.

### End in a point

A loft can close to a tip: a pyramid, a cone or a nose. The first or the last section is a point, the others are sketches. It needs Exact Solids.

1. Draw the outline (or outlines) and choose {{ui:More}}, then {{ui:Loft}}.
2. Choose **Point last** or **Point first** beside **Pick point**, click **Pick point**, then click a point feature, the end of an edge or a spot on a face. The list shows the point as a section, and **Remove** takes it out.

Two worked numbers, both with the tip 30 mm above the outline: a 40 mm square gives a pyramid of 40 × 40 × 30 / 3 = 16,000 mm³; a 40 mm circle gives a cone of π × 20² × 30 / 3 = 12,566.37 mm³, with one smooth side face.

- With one outline, **Ruled** or not gives the same straight-sided solid.
- With two or more outlines and **Ruled**, the sides are straight between the sections and into the point. A 40 mm square, a 20 mm square 20 mm above it and a point at 40 mm give 21,333.33 mm³.
- With **Ruled** off, the side curves pass through every section and end at the point, which stays sharp. The sections then need the same number of sides (a circle beside a square is cut to match).
- **Start** or **End** can be Square or Tangent on the outline at the far end; the end at the point is always free.
- Guide curves work with a point too: see **Into a point with guide curves** below.
- STEP: straight-sided tips and cones are written as exact faces. A tip with smooth sides, or with a Square or Tangent far end, is written as flat facets, and the status line says so.

**Into a point with guide curves**

A loft that closes to a point can follow 1 to 16 guide curves: a spire with four curved ribs, a nose that leans along a spline. Draw each guide from the outline to the point, then tick its sketch under **Guide rails**. The panel counts the curves (**4 of 16**). Guide curves into a point are new and are in the lab.

- Every guide must touch every outline and end at the point, both within 0.01 mm.
- Two curves of one sketch that meet at the point are two guides, so two upright planes can hold four.
- Each side face runs from one guide to the next and ends at the point. With one guide on a circle, the circle is split at the guide and opposite it: the whole tip leans with the guide, and the far side stays a straight line. On an outline with corners, only the faces beside the guide bend.
- **Start** (or **End**, when the point comes first) on the outline can be Free, Square or Tangent. The guides must leave that outline the same way, within 0.5°. The end at the point has no setting: the guides give it.
- Refused, naming the guide: one that stops short of the point or misses an outline, and two that cross or share a place away from the point. A seventeenth guide is refused too, and the message says how many are ticked.
- STEP writes these curved faces as surfaces.

Matching points are not used by the developer kernel.

**Not built:** a face of the part as a section, a point at both ends, model edges as guide curves, curvature-continuous ends on a loft with a centerline, and a closed loft along a centerline.

## Draft

Draft tilts faces so a part comes out of a mold.

1. Choose {{ui:More}}, then {{ui:Draft}} (or {{key:Shift}}+click faces first). With nothing picked you are in pick mode: click each face to tilt, then {{ui:Done}}.
2. Set **Angle (°)**, the **Neutral plane** (where the faces keep their size) and the **Pull direction** (the neutral plane's normal by default). Tick **Tangent chain** to take every wall that meets a picked face smoothly (a flat wall, a rounded corner, the next wall) in one pick.
3. With the Draft selected in the tree, an arrow stands on its first drafted face with the angle beside it. Drag it out to lean the wall out, in to lean it in; the angle moves in steps of 0.5° (hold {{key:Shift}} or {{key:Alt}} to move freely), and the part follows while you drag. Release to keep it, {{key:Esc}} puts it back. Type a number in the box beside the arrow and press {{key:Enter}} for an exact value.

**Type** starts as **Neutral plane**, which tilts the picked faces about the neutral plane; the other types, **Fill under round sides**, **Fixed edges**, **Parting line** and **Move the parting line**, are described below. A positive angle leans the face inward along the pull and removes material; a negative one adds it. The neutral plane starts as the Top plane. Flat faces, cylinders and cones can be drafted. A cylinder or cone whose axis runs along the pull becomes a cone leaning the angle you set (a cone is set to that angle, not changed by it); each point of the wall moves sideways by its height above the neutral plane × tan(angle), and the cap or floor next to it follows the new rim. A Ø30 × 40 boss drafted 5° about the plate top is 30 − 2·40·tan 5° = 23.00 mm across at the top; −5° makes it 37.00 mm. On a hole or a pocket wall the same angle narrows it going away from the neutral plane. A wall whose axis is not along the pull, a sphere, a torus, a freeform face, or an angle so large that the wall would cross its own axis is refused, naming the face. The four sides of a 100 × 100 × 50 block drafted 5° about its bottom become a frustum of exactly h/3·(a² + b² + ab), with b = a − 2h·tan 5°.

### Fill under round sides

For a round side that lies across the pull direction, such as a cylinder on its side, set **Type** to **Fill under round sides**. Below the line where such a side reaches the angle it would hang in the mold. The Draft fills that room with walls that touch the side along that line and run down to the neutral plane at the angle. It only adds material, and only above the neutral plane. It takes cylinders and cones in any position, spheres, and rings whose axis is the pull direction. A flat end of a cylinder, a cone or part of a ring that does not face down is left as it is. Under an upright end the fill stops at it and becomes part of that face, and so it does at a flat cut down a sphere or an upright side; under an end that faces partly up, the fill runs down from its lower edge with a wall of its own at the angle. Under an end that faces down, such as the lower end of a tilted cylinder, the fill runs on, so that end releases too. A rounded or chamfered end is filled up to the flat face past it, and a side that runs into a wall through a rounded or chamfered root is filled as far as the wall. A Ø20 cylinder lying with its axis 15 mm above the neutral plane, filled at 5°, is 2 · (10 + 15·sin 5°) ÷ cos 5° = 22.70 mm wide at the neutral plane.

What the side goes round stays open: a bore along it and a pocket from above. A hole or a slot that is seen right through along the pull goes on down through the fill to the neutral plane. A flat or a lengthwise groove, such as a keyway, cut into the underside is filled; a groove turned round the side stays unless its floor is picked too. Holes and pockets of other features that open downward into the room under the side are filled, and the fill covers the mouth of a bore that opens in an end facing down, so make those after the Draft. A hole or a slot cut in from the side whose mouth the fill would cover is refused, and so is a cut that would leave the fill in pieces: add the Draft first and cut them afterwards. A hole centred at the widest part of the side, clear of its ends, is not refused: it is cut on down to the neutral plane as a slot. One centred higher that still reaches into the fill can be refused.

A flat or freeform face, the inside of a hole or a pocket, a ring on another axis, a pull direction that is not square to the neutral plane, an angle of zero or less, and a side with nothing left to fill are refused in words. There is no drag arrow for this type: type the angle in the panel.

### Every wall from a parting plane

New in 0.16 and in the lab. A **parting plane** is where the two halves of a mold meet. In the Draft panel set **Walls** to **Every wall from the parting plane**: there is nothing to pick. Choose the **Parting plane** and the **Angle (°)**.

Every wall of the part (a flat face, cylinder or cone that runs along the direction square to the plane) is drafted so that material is taken away going away from the plane, on both sides of it. A negative angle adds material instead. Floors, tops and faces that are not along that direction stay as they are.

- A flat wall that crosses the plane is split along it, and each half leans its own way. The crease this leaves at the plane is intended.
- A round wall that crosses the plane, such as a hole drilled right through, a boss or a rounded corner that runs from one side to the other, is split there too: each half becomes a cone of its own, the same size as before at the plane. Going away from the plane a hole widens and a boss narrows by the distance × tan(angle), so a 10 mm hole 15 mm deep on each side drafted 3° is 10 mm at the plane and 11.57 mm at both ends. Rounded corners and slot ends stay smooth with the flat walls beside them.
- A wall that already leans by the angle or more is left as it is and listed (for a cone across the plane, only the half that leans enough).
- A round face whose axis is not along the pull, such as a hole drilled from the side, is listed with that reason and left as it is.
- Where two round walls meet at a sharp edge, as with two overlapping bosses or holes, a narrow strip along that edge does not get the full angle and is not listed. Check such a part with [Draft analysis](topic:draft-analysis).
- The panel counts the walls drafted above the plane (the side the plane faces) and below it (a split wall counts on both), the flat walls split, the round walls split and the walls left alone.
- With the angle at 0, or when no wall can be drafted, the step says why and the part is not changed.
- **Angle, side two (°)** gives the side below the plane an angle of its own; see [An angle for each side](topic:sweep-loft-draft#an-angle-for-each-side).
- This choice is built by the mesh kernel, also when Exact Solids is on. On a part with several separate solids it takes the walls of all of them.

Try it: draw a 60 × 40 rectangle on the Top plane, extrude it 30 with **Mid plane**, add a Ø20 boss on top, choose {{ui:Draft}}, set **Walls** to **Every wall from the parting plane** and keep the Top plane and 3°. The panel reads 5 drafted above, 4 below, 4 flat walls split, 0 left alone.

### Fixed edges and a parting line

In the lab. **Type** in the Draft panel says what stays where it is. **Neutral plane** is the draft described above. **Fixed edges** and **Parting line** turn each wall about an edge of its own, measured against the **Pull direction** (square to Top by default).

**Fixed edges.** Click the edge that stays on each wall, then {{ui:Done}}. Faces are optional: click them too to draft only those walls. Each wall turns about its edge: pick the four top edges of a box with 5° and the walls lean in going up, the top face keeps its size and the bottom grows. A sloped edge works too. An edge closer to the pull direction than the angle has no such wall and is refused, naming the face.

**Parting line.** Click a chain of edges round the part (edges of the walls, or lines made with {{ui:Split face}}); it may rise and fall. In the Edit group's {{ui:More}} menu, {{ui:Select tangent chain}} and {{ui:Select loop edges}} add the edges that run on from the last one, and edges picked before you choose {{ui:Draft}} start a parting line. Choose **Sides**: along the pull, the other side, or both. Walls lean away from the chain (a negative angle: the other way) and with this type the chain does not move (to keep the far edges instead, see [Move the parting line](topic:sweep-loft-draft#move-the-parting-line)). Where the chain steps, the wall gets a step face. An upright piece of the chain only joins two others.

- A cylinder or cone whose axis runs along the pull is drafted when its edge is a circle square to the axis: a round boss with its base circle picked becomes a cone.
- Any other curved case is refused, naming the face, because the new wall would be a free-form surface: spheres, tori, freeform faces and curved edges on flat walls.
- If an earlier change removes a picked edge, the step says so; pick again.
- These two types are built by the mesh kernel, also with Exact Solids on, so the body has facets from this step on. Very sharp or very wide corners between sloped walls are worth a look with [Draft analysis](topic:draft-analysis).

Try it: extrude a 60 × 40 rectangle 30 with **Mid plane**, choose {{ui:Draft}}, set **Type** to **Fixed edges**, click the four top edges, then {{ui:Done}} and set 5°.

### An angle for each side

New in the lab. With **Parting line**, **Move the parting line** or **Every wall from the parting plane**, the panel has a second box, **Angle, side two (°)**. Side one is the side the pull direction points to (above the parting plane) and takes **Angle (°)**. Leave the side two box empty to use the same angle on both sides; type 0 to leave side two upright. The box takes an equation like any other size (`=angle * 2`), a script names it `angle2`, and the arrow on a side two face drags it. A [wall rule](topic:part-properties) draft angle sets both sides.

### Move the parting line

New in the lab. Set **Type** to **Move the parting line**. Each wall keeps its **far edge** (the edge farthest from the parting line along the pull, on each side) and leans from there, growing outward towards the line. Material is added and the far outlines keep their size; the parting outline gets larger by the wall's height × tan(angle). A negative angle takes material away.

- **Parting** says where the line is: **Picked parting line** (click a chain of edges, as for **Parting line**) or **Parting plane, every wall** (choose a plane; there is nothing to pick). A wall that crosses the plane leans from both of its far edges.
- A round wall becomes a cone from its far circle, so a cylinder becomes two cones that meet at the line.
- Where the two sides reach the line at different offsets, a flat **ledge** closes the gap, lying on the parting surface (it follows a chain that steps or slopes). The panel and the step's note give the largest ledge width.
- **Solve the second angle** sets side two to atan(h1 × tan(angle) / h2), where h1 and h2 are the two heights, so no ledge is left. It is off, and says why, when the heights are not the same all along the line, when only one side is drafted, when no wall reaches both sides, or when an equation drives the second angle.
- A far edge must be level with the pull direction, and there can be only one of them above any point of the wall: a sloped far edge, or a window that puts two far edges above one another, is refused, naming the face.
- This type is built by the mesh kernel, also with Exact Solids on.

Try it: extrude a 60 × 40 rectangle 30 with **Mid plane**, choose {{ui:Draft}}, set **Type** to **Move the parting line** and **Parting** to **Parting plane, every wall** (the Top plane), 5°. The top and bottom stay 60 × 40 and the middle grows to 62.62 × 42.62.

## Messages

| Message | What to do |
|---|---|
| "Sweep needs Exact Solids. …" / "Pipe needs Exact Solids. …" / "Loft needs Exact Solids. …" | Switch Exact Solids on in the kernel menu of the status bar |
| "The profile's plane has to pass through one end of the path …" | Move the profile sketch to the start (or end) of the path, or set **Profile position** to **At the start of the path** |
| "A bend radius of … mm does not fit: leg … of the path is … mm long. …" | Type the radius the message offers or less, or lengthen that leg |
| "A bend radius of … mm is too tight …" | Use more than half the outside diameter, or 0 |
| "A wall of … mm leaves no bore …" | Make the wall thinner than half the diameter, or 0 for a solid rod |
| "The path has a gap: its curves do not join end to end …" | Join the path's curves; in separate sketches their ends must meet exactly |
| "The profile runs into itself at a tight bend or corner, … mm along the path …" | Use a smaller profile or a gentler bend at the ringed place |
| "Two stretches of the sweep run into each other …" | Move the path apart there, or use a smaller profile |
| "The profile's plane has to cross the closed path …" | Draw the profile where the path crosses its plane |
| "A closed path takes no End scale, and only whole turns of Twist …" | Set **End scale** to 1 and **Twist** to 0 or a multiple of 360 |
| "The path runs straight along the up direction …" | Choose another **Up direction**, or **Follow the path** |
| "A loft section needs exactly one closed loop" | The sketch has outlines side by side: split it, or remove the extra loop |
| "… has a different number of openings (…) from …" | Give every section the same number of openings |
| "… has a loop inside an opening" / "The loops of … cross or touch" | Keep each opening clear inside the outline, with nothing inside it |
| "An opening runs into the outside wall or into another opening" | Move the loops, or change which loop goes with which under **Openings** |
| "A loft to a point cannot carry openings" | Use a sketch for that end, or draw the sections without openings |
| "A section with openings needs Exact Solids" | Switch Exact Solids on in the kernel menu of the status bar |
| "Matching line … has no point on …" | Press **Pick again** on that line, or remove it |
| "The matching lines cross …" / "Matching lines … meet in one point …" | Remove a line, or drag a marker so the lines keep one order and each has its own point |
| "Between matching lines … the number of sides differs …" | Add a line between those two, with its point on a side of the section that has fewer |
| "The guide curve … goes against the matching points …" | Change the guide or the matching lines |
| "A point can only be the first or the last section." | Use **Up** to move the point to the top or the bottom of the list |
| "The point lies in the plane of …, so the tip has no height." | Move the point away from that section's plane |
| "The point is on the same side of … as the section before it …" | Move the point past the last outline |
| "Smooth sides into a point need the same number of sides …" | Tick **Ruled**, or draw the outlines with matching sides |
| "A loft into a point follows up to sixteen guide curves …" | Untick some guides |
| "The centerline has a corner …" | Join the two curves with an arc that touches both |
| "The centerline does not cross … near its outline …" | Draw the curve through every section |
| "The centerline bends too sharply for the section …" | Widen the bend or use smaller sections |
| "Guide … ends … mm from the point." | Draw the guide on to the point (snap its end to it) |
| "The end at the point cannot be Square or Tangent …" | Set that end to **Free** |
| "A closed loft needs three or more sections" | Add a section, or clear **Closed** |
| "… is an open curve. On a closed loft every guide curve must be closed." | Close the guide, or untick it |
| "There is a sharp edge of the part under …, so there is no curvature to take up there" | Use **Tangent**, or draw the section on another outline |
| "The faces beside … have no curvature that can be read, so the loft cannot take it up" | Use **Tangent** on that end |
| "Curvature to the faces cannot be used with a centerline. …" | Choose **Tangent**, or clear the centerline |
| "A closed loft cannot have a point as a section" | Remove the point, or clear **Closed** |
| "A closed loft cannot follow a centerline. …" | Clear the centerline or clear **Closed** |
| "The closed loft could not be made through these sections" | Check the order of the list; sections should follow one another round the ring |
| "A closed loft and Curvature to the faces need Exact Solids" / "Profile position at the start of the path needs Exact Solids" | Switch Exact Solids on in the kernel menu of the status bar |
| "Only one end of a loft can be a point." | Replace one of the points with a sketch |
| "Guide … misses section … by … mm." | Move the guide's end or the point where it passes so it lies on that section's outline |
| "Guide … leaves section … at …° to the square or tangent end …" | Start the guide in the direction the end asks for, or set that end to **Free** |
| "A tangent end needs a face of the part beside section …" | Draw the section on the outline of a face, or use **Square to the section** |
| "The body has no wall along the pull of the parting plane …" | Choose a parting plane the walls stand square to |
| "No wall could be drafted …" | The walls already lean enough, or the round faces are not along the pull: change the angle or the plane |
| "… cannot be drafted about this neutral plane …" | The face is parallel to the neutral plane or does not meet it |
| "Draft: this face cannot be drafted: only flat faces, cylinders and cones can be." | A picked face is freeform. Remove it |
| "… is a sphere or a torus, which cannot be drafted …" | Remove that face from the pick, or set **Type** to **Fill under round sides** (a ring's axis has to run along the pull) |
| "… is round but its axis is not along the pull direction …" | Set the pull direction along the cylinder's axis, set **Type** to **Fill under round sides**, or remove the face |
| "… the wall would cross its own axis before its far end …" | Use a smaller angle |
| "… is flat: Fill under round sides is for round sides. …" | Set **Type** to **Neutral plane** for a flat face |
| "Fill under round sides needs a pull direction square to the neutral plane." | Pull along the neutral plane's normal, or choose another neutral plane |
| "Nothing under … needs filling above the neutral plane." | The side already reaches the angle there, or it lies below the neutral plane |
| "A hole or a slot cut through … would leave the fill in pieces …" / "… would be closed by the fill …" | Add the Draft before that hole or slot, and cut it afterwards |
| "The fill under … would touch the part along one edge only …" | The round side starts on a flat face that faces down, above the line where the fill would touch it, so the fill would be a loose wall. Carry the round side farther down, or leave the Draft out |
| "Pick the edges the walls turn about" | With **Fixed edges** or **Parting line**, click at least one edge, then {{ui:Done}} |
| "A picked edge of the draft is gone … Pick again." | An earlier change removed the edge: pick it again |
| "The picked edges do not form one chain without branches" | A parting line is one chain: remove the edge that branches off or stands apart |
| "… its edge lies closer to the pull direction than the draft angle …" | Use a smaller angle, another edge or another pull direction |
| "… cannot be drafted this way: the new wall would be a free-form surface …" | Remove that wall from the pick |
| "… its picked edge is a curve …" | Pick a straight edge on a flat wall |
| "… faces along the pull, so it is not a wall …" | Pick an edge of a wall, not of a floor or a top |
| "Pick the edge that stays on …" | With **Fixed edges**, every picked face needs a picked edge |
| "… has picked edges above one another. …" | Keep one edge across each part of the wall |
| "No wall touches the picked edges in a way that can be drafted" | Pick edges of walls that run along the pull |
| "… its far edge is not level with the pull direction …" | With **Move the parting line** the far edge is what stays: level it, or use **Parting line** |
| "… has two far edges above one another on one side …" | Use **Parting line**, or divide the wall with {{ui:Split face}} first |

:::note
Not built yet: thin-wall and surface sweeps, draft on freeform faces, and tilting a spherical face about the neutral plane. With Exact Solids on, a draft of a cylinder or cone, one with Tangent chain, one that fills under round sides, or one about fixed edges, a parting line or a moving parting line is built on the mesh kernel (the part falls back to it for that step). See [What is not built yet](topic:not-built-yet).
:::
