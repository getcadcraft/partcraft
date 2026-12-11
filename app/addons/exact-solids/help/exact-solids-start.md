---
title: Exact Solids: the part as an exact solid
summary: Switch the Exact Solids add-on on and PartCraft rebuilds the part on true planes, cylinders, cones, spheres and tori with true edge curves. What is exact, what is fitted, what falls back to the mesh kernel, and how the STEP file is written.
section: start
order: 1
keywords: exact solids, exact kernel, solid kernel, b-rep, brep, exact volume, fillet, corner blend, chamfer, shell, draft, sweep, loft, step, true surfaces, mesh kernel, fallback, add-on
---

## What it is

PartCraft builds a part with its mesh kernel: round faces are flat facets, and the volume is the volume of those facets. Exact Solids is an add-on that builds the same feature history as an exact solid instead. It is free and it is off until you add it and switch it on in {{ui:Settings}} › {{ui:General}} › {{ui:Add-ons}} › {{ui:Exact Solids}}. Switched off again, PartCraft is the app it was: the same part, built by the mesh kernel.

It comes with two engines; you do not add them yourself. The CadCraft solid engine makes the solid from your sketches and joins it with exact Booleans. The SMLib engine makes fillets with corner blends, chamfers, shells, sweeps and lofts; it is fetched the first time a part needs one of those, not when the page opens.

## What you see

- The kernel chip in the status bar reads {{ui:Exact Solids}}. Hold the pointer over it to read what the last rebuild was built on.
- A hole is a true cylinder, a countersink a true cone, a revolved arc a true sphere or torus. Click a face and {{ui:Properties}} names its kind, such as Cylinder (exact) with its radius. The face names are the ones PartCraft uses on the mesh kernel, so sketches on faces, fillets on edges, Simulation and Manufacture keep working. Faces that lie on one surface merge into one face. The merged face answers to every name it took in, so a fillet, chamfer, shell or draft that names the second feature's face still builds. The other workspaces read the same result but were not tested with the add-on.
- The part's volume and surface area, in the {{ui:Part}} section of the left panel, come from the surfaces, not from facets. The picture on screen is still a tessellation of the solid, and {{ui:Views}} › {{ui:Mass properties}} still measures that picture's triangles, the center of mass included; its {{ui:Method}} row says so.
- {{ui:Export}} › {{ui:STEP AP242 (exact solid)}} writes the file from that solid, with true surfaces and true edge curves, and the status line says so.
- In the {{ui:Surfaces}} workspace, {{ui:Union}}, {{ui:Subtract}}, {{ui:Intersect}} and the two fillets of the Solids group go through the same kernel contract. While the add-on is on, the panel also has an {{ui:Exact Solids}} group with two buttons: {{ui:Chamfer edges (Exact Solids)}} and {{ui:Shell (Exact Solids)}}.

## What it builds

From sketch profiles made of lines, arcs and circles:

- Extrude: blind, mid-plane, two directions, through all; add, cut, intersect. With a taper. Up to a flat face, an offset from it, a vertex, or the next face. Of chosen regions of a sketch (tested outside the page only). A taper together with two directions or mid-plane, and an extrude up to a next face that is curved, are feature errors, not fallbacks.
- Revolve: a full turn or part of a turn. A whole circle turned round an axis makes a torus.
- Hole: simple, counterbore, countersink, and tapped (the hole is drilled at the tap drill's size; the thread is cosmetic).
- Linear and circular patterns and Mirror, of features and of the whole body (a Mirror of the whole part only while it has one body). A pattern of chosen bodies makes each copy a new body.
- Several bodies, each with the same id and name it has everywhere in PartCraft: an extrude, revolve, sweep or loft with {{ui:New body}}, and an added shape that stays clear of every body, start one. {{ui:Combine}} (join, cut, intersect, keep the tools), {{ui:Move body}} (translate, point to point, rotate, align, copy), {{ui:Scale body}} (the same factor on every axis for any shape; different factors only for flat faces and straight edges), {{ui:Split}} (a plane, a flat face or one straight line of a sketch; both pieces or one side) and {{ui:Web}} (thin walls from open lines and arcs), {{ui:Cells}} (every cell that planes cut out of a body is a body), {{ui:Bounding body}} (a box or a cylinder round the bodies, a new body) and {{ui:Remove body}} work on them, the {{ui:Path pattern}} copies features or bodies along lines, arcs and circles, a {{ui:Rib}} fills a gusset from a chain of lines, and each body can be exported alone.
- Fillet with one radius; edges that meet get a corner blend. Fillet with a radius that changes along the edge (approximate).
- Chamfer with one distance. Chamfer with two distances or an angle, on a straight edge between two flat faces whose ends are free.
- Shell, also after fillets.
- Draft, on flat faces: every corner of a drafted face must be a corner of three flat faces with straight edges.
- Sweep (approximate): the path is sketched lines and arcs in one plane, open, and the profile is square to its start.
- Loft between sketch sections with one closed loop each. Between two sections of lines or circles it is exact; a smooth loft through three or more is approximate.

## What falls back to the mesh kernel

- A path pattern along a spline, an ellipse or a conic; a rib in a part of several bodies; a Split by several lines or a curve of a sketch; a Scale of a curved body by different factors; a cut or an intersect by a sweep or a loft when the part has several bodies; a mirror of a part of several bodies. The mesh kernel keeps one solid, so the step is left out and the status line says so.
- An extrude up to a face together with a taper or a second direction. A taper on a profile where an arc meets its neighbor at a corner.
- An extrude with a twist: its sides are stepped flat facets, so they are approximate.
- A modeled thread, and the thread feature.
- Draft on a round face, on a face with a curved edge, or at a corner where more than three faces meet.
- A chamfer with two distances or an angle on any other edge.
- A sweep along a spline, a closed path, an edge of the part or a path out of one plane; a sweep with a guide or a fixed orientation; a sweep with a scale or a twist on a path with sharp corners.
- A loft to a point, from a face of the part, or with guide rails.
- A pattern or mirror of a sweep or a loft. A mirror of a body that has fitted edges.
- A shell where only some edges of the opened face are rounded.
- A profile with a spline, sheet metal, weldment members, surface features, bodies made from a mesh or a STEP file, and anything else the exact kernel refuses.

When a part has one of these, the whole part is rebuilt on the mesh kernel for that rebuild. The status line says which feature and why, the feature carries the same sentence in the history, and the chip reads {{ui:Mesh kernel (fallback)}}. A part is never shown as exact when it took the mesh path.

## Where exact stops

Where two rounds meet at a corner whose third edge is sharp, the SMLib engine fits the meeting curve. We measured it on one test part, a block with its four top edges rounded: the fitted curves lie 0.00000014 mm from their faces. That is one part; no other was measured. Such a part is a solid of true surfaces, but it is approximate: its volume is that engine's own integral and the chip's note says approximate. Its STEP file is still written from the same solid, and the status line says which edge curves are fitted, not exact, with their measured distance.

Also approximate, and said: a fillet whose radius changes, a sweep, a smooth loft through three or more sections, and a shell after fillets. For a fillet whose radius changes, which end gets which radius follows the engine's own edge direction; check it on your part.

The SMLib engine refuses a shell when only some edges of the opened face are rounded. The part then falls back to the mesh kernel as a whole.

If a solid cannot be written as STEP, the status line says why, and the file is written from the faces of the display mesh instead.

## How long a rebuild takes

A rebuild is still slower than on the mesh kernel. Measured in the real page on our test server: a plate with a hundred holes took 1.7 s to build the first time, 1.4 s after an edit of its last feature, and 16 ms when nothing had changed. The mesh kernel rebuilt the same plate in 0.32 s. An edit rebuilds from a saved point near the changed feature, not from the first feature.
