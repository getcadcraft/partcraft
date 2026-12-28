---
title: Ribs and gussets
summary: Stiffen a part with a rib drawn as one open curve: it fills from the curve to the walls, a set thickness across the sketch plane, on the side you choose.
section: tasks
order: 92
keywords: rib, gusset, divider, rib as a separate body, join to the body, rib draft angle, web draft angle, tapered rib, molding, casting, spline rib, curved rib, elliptical rib, web, stiffener, brace, bracket, corner support, thin wall, strengthen
---

:::note
**Ribs need the Exact Solids add-on.** Switch it on in the kernel menu of the status bar. The default kernel keeps no exact walls, so with it the Rib row says "needs Exact Solids" and the rib is left out; the rest of the part still builds.
:::

A **rib** (or gusset) is a thin wall that stiffens a part, such as the triangle inside an L-bracket's corner. You draw only its free edge: PartCraft fills the space between that edge and the walls. It needs **Exact Solids** (see [The mesh kernel](topic:solid-kernels)). It works in a part of one body or of several.

Ribs from splines and parts of ellipses are in the lab build (0.15). A draft angle on a rib is in the lab build (0.16), and on a Web in the lab build (0.17).

## Add a rib

1. Make a plane through the middle of where the rib goes (for an L-bracket 40 deep, a plane 20 in front of its sketch: see [Reference planes, axes and points](topic:reference-geometry)).
2. Sketch on it **one line** from wall to wall — or a few lines, **arcs**, **splines** and **parts of ellipses** end to end for a bent or curved rib edge. The chain may stop short of the walls: its ends are carried on (a curve's end on along its tangent) until they meet them. A curve gives a smooth curved face, made from the curve itself, not from short flat pieces. The chain has to run one way across the line from its first end to its last: a curve that turns back on itself is refused. A hand check: an arc of radius 60 across the corner of a bracket whose legs are 100 long and 10 thick (the arc centered at 75, 75, from 5, 60 to 60, 5), 4 thick, adds 4 × (612.5 − 146.58) mm³.
3. Select the sketch and choose {{ui:More}} › {{ui:Rib}}.

The rib fills from the line to the walls on the side toward the middle of the part, so a gusset lands in the inside corner. If that side is open and the other is closed, PartCraft flips it for you and says so.

## Settings

- **Thickness (mm)** is the rib's thickness across the sketch plane. It can be driven by a parameter.
- **Thickness** (the choice below it): **Centered on the sketch plane**, **In front of the plane** (along its normal) or **Behind the plane**.
- **Flip** fills the other side of the line.
- **Join to the body** (on by default; lab build, 0.16): the rib becomes part of the body it meets. Off, the wall stays a **body of its own**: see [Keep the rib as a body of its own](topic:rib#keep-the-rib-as-a-body-of-its-own).
- **Draft angle (degrees)** tapers the rib for molding and casting: both side faces lean, so the rib is thinner at its drawn (free) edge and thicker toward the walls. Leave the box empty (or type 0) for one thickness. The most is 30°. With an angle set, **Thickness at** says where the thickness you typed is measured: **Sketched edge** or **Root**, the deepest point where the rib meets the walls.

## Keep the rib as a body of its own

With **Join to the body** off the wall is fitted to the part exactly as before (it ends at the faces it meets), but it is not joined: the Bodies list shows it as a second body, named after the step. You can rename, hide, color and export it like any body; a STEP export writes it as a solid of its own. A draft angle works the same way.

A hand check: an open box 80 × 60 × 40 with 2 mm walls and floor, and one line across it at a height of 30, a 2 mm rib with **Join to the body** off: two bodies, the box unchanged, and a divider 2 × 56 × 28 = 3136 mm³ that touches the walls and the floor with no gap and no overlap.

**In a part of several bodies** the wall is fitted against all the bodies it meets, so a second divider ends at the first one. With **Join to the body** on, the wall joins the one body it meets; a wall that meets two or more is refused: switch the setting off, or draw the line so that it meets one body only. A **Web** has the same setting and the same rules (see [Bodies](topic:bodies#web)).

A part with a rib kept as a body of its own cannot be opened by an older PartCraft.

## Draft angle

The thickness grows with the distance *s* from the free edge, measured square to the line between the chain's two ends: thickness at the edge + 2 × *s* × tan(angle). The rib's middle stays where the rib without draft has it, also with **In front of the plane** and **Behind the plane**, so one face then crosses the sketch plane. For a bent or curved chain, *s* = 0 is the chain's point farthest back.

A hand check: an L bracket with a 60 × 60 profile, 10 thick and 40 deep, and a rib line from (10, 50) to (50, 10). The inside corner is 28.28 from the line. A 4 mm rib with a 3° draft and **Sketched edge** is 4.00 thick at the line and 6.96 at the corner. With **Root** it is 4.00 at the corner and 1.04 at the line.

With **Root** a large angle would leave no thickness at the edge. The rib is then refused, and the message gives the largest angle that works (4.04° in the bracket above). A drafted rib needs Exact Solids, like any rib. A part with a drafted rib cannot be opened by an older PartCraft.

## Draft angle on a Web

A **Web** (see [Bodies](topic:bodies)) has the same **Draft angle (degrees)** box, up to 30°; empty or 0 is one thickness. It is in the lab build (0.17). Select the Web and set the angle in its Properties (see [Bodies](topic:bodies) for making a Web). Every wall tapers along the direction square to its sketch: thin at its free edge and thicker toward the part, both side faces leaning by the angle. With an angle set, **Thickness at** says where the thickness you typed is measured: **Free edge** or **Root**.

The free edge is the end of the walls farther from the part's center of mass, so in an open box it is the open top, whether the sketch is on the rim or on the floor. The thickness at depth *d* below the free edge is thickness at the edge + 2 × *d* × tan(angle). With **Root** the typed thickness is at the deepest point of the walls built without draft.

A hand check: a box 60 × 40 × 20 with 2 mm walls and floor, open at the top, and one web across it, 2 thick, with a 2° draft. It is 2.000 thick at the top and 2 + 2 × 18 × tan 2° = 3.257 at the floor, and it adds 56 × 18 × (2 + 18 × tan 2°) = 2,649.6 mm³. With **Root** it is 2.000 at the floor and 0.743 at the top. Crossing walls join into one solid, a corner between two lines keeps its miter, and arcs, circles, splines and ellipses take the draft too.

An angle that would leave less than 0.02 mm at the free edge is refused with the largest angle that works (3.14° in the box above with **Root**). A spline or ellipse that cannot be offset that far is refused, and the message says where the curve starts. A part with a drafted web cannot be opened by an older PartCraft.

Some Webs do not build, with or without a draft: one with an arc that ends exactly on a wall face of the part, and some with the thickness to one side only. If a Web is left out, try moving its lines.

## Messages

- **On this side the rib's edge never meets the body** — nothing closes in the space on that side: tick or untick **Flip**, or move the line so walls bound it.
- **A rib needs one open chain of lines, arcs, splines and parts of ellipses in its sketch** — the sketch has a closed shape (a whole ellipse or a closed spline too), or pieces that do not join end to end into one chain.
- **The rib's chain crosses itself** — the curve or the lines cross or touch themselves; the message says where in the sketch.
- **A rib along a conic is not built yet** — draw the rib from lines, arcs, splines or ellipses.
- **The rib's chain turns back on itself** — a curve such as an arc that runs close to a half circle or more (its ends point across the line from its first end to its last) would make the strip cross itself: split it into ribs that each run one way.
- **This wall meets more than one body** — the part has several bodies and **Join to the body** is on, but the wall touches two or more. Switch it off to keep the wall as a body of its own, or draw it so that it meets one body only.
- **The rib's edge runs inside the body there** — the line lies inside the solid; draw it in the open space between the walls.

The thickness of a rib is measured across the sketch plane, so no curve's bend limits it. A part with a spline or ellipse rib is shown as approximate (spline geometry). A pattern or mirror of the rib **feature** is not built for a spline or ellipse rib: mirror or pattern the whole body instead. Some exact-only steps after such a rib (a draft, for one) may not be built on that part; make them before the rib. A chain that ends exactly on a wall's face, with its tangent running along that face, may not build: let the chain end a little inside the wall. Not built: ribs on the default kernel, several ribs from one sketch.
