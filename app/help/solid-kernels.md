---
title: The mesh kernel
summary: This version of PartCraft builds every part with a mesh kernel that runs in your browser. What that means for round faces, volumes and files, how to tell it is working, and which features wait for an exact kernel.
section: start
order: 40
keywords: kernel, mesh, manifold, exact, b-rep, faceted, curves, opencascade, occt, fillet needs exact, not built, offline, webassembly
---

A geometry kernel is the engine that turns your history into a solid. This version of PartCraft has one: the **mesh kernel** (manifold-3d). It runs on your computer as a small WebAssembly program and is ready a moment after the app opens. Nothing about your part is sent anywhere.

| | Mesh kernel |
|---|---|
| Round shapes | Flat facets. **Curves** in the part panel sets how fine |
| Volumes and areas | Of the faceted solid, a little low on round parts |
| Sketches, extrude, cut, revolve, holes, patterns, mirror, reference planes | Yes |
| Fillet and Chamfer | On straight edges between flat faces; rounds that meet are mitered |
| Shell and Draft | Shell opens flat faces (exact wall thickness); Draft tilts flat faces |
| Exports | STL, 3MF, STEP (exact: round faces written on their true surfaces; or faceted), drawing PDF and DXF |
| Drawing views | Drawn from the facets, section views included |
| Faces and edges | Named and known by kind (flat, cylinder, cone, sphere, torus; straight, circle), taken from the sketches: the Simulation, Generative and Manufacture workspaces, Measure, picking and the hole table use them |

The chip near the right end of the status bar says **Mesh kernel** while it builds your part.

## Name the kernel in a part

A part can name its kernel, so it builds the same way wherever it is opened. In a [part script](topic:scripts-and-cli) the first line is `kernel exact` or `kernel mesh`; in Python it is `cadcraft.part.kernel("exact")`; on the command line it is `--kernel exact` or `--kernel mesh`. For a part that names a kernel, the status bar's menu changes the part (one undo step). A part that names `exact` switches the Exact Solids add-on on when it is off; the add-on then stays on until you switch it off in the menu or in Settings.

In the lab: a chamfer's **Mitred** or **Flat** [corner choice](topic:fillet-chamfer-shell#where-chamfered-edges-meet) gives the same shape on every kernel; where an exact kernel cannot make it, that step is built by the mesh kernel and says so.

## What waits for an exact kernel

An exact (B-rep) kernel keeps true circles, cylinders and cones, and smooth fillets on any edge, sweeps, lofts, surfaces, ribs, several bodies and STEP import with curved faces kept exact are built on one. (Exact STEP export does not wait for it: the mesh kernel knows each face's true surface from the sketch, and the export writes those.) Earlier lab builds of PartCraft used OpenCascade for that. Its license (the LGPL) does not fit this release, where every app is Apache-2.0 and uses only permissively licensed libraries, so it is not included. Nothing here has a date.

The **Exact Solids** add-on, switched on in the status bar's kernel menu, builds sweeps, pipes, lofts, ribs, several bodies and more. With it off those say they need it; the features no kernel here builds say **Not built yet** when you choose them: the status bar gives the reason, and their buttons' tooltips end with "not built yet (needs an exact kernel)". [What is not built yet](topic:not-built-yet) lists each one with what to do instead.

A part made with them in an earlier build still opens. Those features stay in the history marked as not built (hover one for the reason), the rest of the part builds, and saving keeps them unchanged.

## Round faces and Curves

The mesh kernel draws a circle as a polygon. **Curves** in the part panel sets how many sides a full circle gets; more sides look smoother and measure closer to the true value, and take longer to build. Volumes, areas and distances from {{ui:Measure}} are of this faceted solid: for a hole or a boss they are a little smaller than the round shape's.

## Online and offline

The mesh kernel is part of the app's own download. To work with no connection, save PartCraft for offline use while you are online: choose {{ui:Save for offline}} in the app bar and wait until it says **Offline ready**. Details: [Working offline](common:offline).
