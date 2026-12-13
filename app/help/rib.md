---
title: Ribs and gussets
summary: Stiffen a part with a rib drawn as one line: it fills from the line to the walls, a set thickness across the sketch plane, on the side you choose.
section: tasks
order: 92
keywords: rib, gusset, web, stiffener, brace, bracket, corner support, thin wall, strengthen
---

:::note
**Ribs need the Exact Solids add-on.** Switch it on in the kernel menu of the status bar. The default kernel keeps no exact walls, so with it the Rib row says "needs Exact Solids" and the rib is left out; the rest of the part still builds.
:::

A **rib** (or gusset) is a thin wall that stiffens a part, such as the triangle inside an L-bracket's corner. You draw only its free edge: PartCraft fills the space between that line and the walls. It needs **Exact Solids** (see [The mesh kernel](topic:solid-kernels)) and a part with one body.

## Add a rib

1. Make a plane through the middle of where the rib goes (for an L-bracket 40 deep, a plane 20 in front of its sketch: see [Reference planes, axes and points](topic:reference-geometry)).
2. Sketch on it **one line** from wall to wall — or a few lines and **arcs** end to end for a bent or curved rib edge. The chain may stop short of the walls: its ends are carried on (an arc's end on along its tangent) until they meet them. An arc gives a smooth curved face. The chain has to run one way across the line from its first end to its last: an arc that turns back on itself is refused. A hand check: an arc of radius 60 across the corner of a bracket whose legs are 100 long and 10 thick (the arc centered at 75, 75, from 5, 60 to 60, 5), 4 thick, adds 4 × (612.5 − 146.58) mm³.
3. Select the sketch and choose {{ui:More}} › {{ui:Rib}}.

The rib fills from the line to the walls on the side toward the middle of the part, so a gusset lands in the inside corner. If that side is open and the other is closed, PartCraft flips it for you and says so.

## Settings

- **Thickness (mm)** is the rib's thickness across the sketch plane. It can be driven by a parameter.
- **Thickness** (the choice below it): **Centered on the sketch plane**, **In front of the plane** (along its normal) or **Behind the plane**.
- **Flip** fills the other side of the line.

## Messages

- **On this side the rib's edge never meets the body** — nothing closes in the space on that side: tick or untick **Flip**, or move the line so walls bound it.
- **A rib needs one open chain of lines and arcs in its sketch** — the sketch has a closed shape, or pieces that do not join end to end into one chain.
- **A rib along a spline, ellipse or conic is not built yet** — draw the rib from lines and arcs.
- **The rib's chain turns back on itself** — an arc that runs close to a half circle or more (its ends point across the line from its first end to its last) would make the strip cross itself: split it into ribs that each run one way.

The thickness of a rib is measured across the sketch plane, so no arc's radius limits it. A chain that ends exactly on a wall's face, with its tangent running along that face, may not build: let the chain end a little inside the wall. Not built: ribs on the default kernel, a draft on a rib, several ribs from one sketch.
- **The rib's edge runs inside the body there** — the line lies inside the solid; draw it in the open space between the walls.
