---
title: Open a FreeCAD file
summary: Bring a FreeCAD file (.FCStd) into PartCraft. Its solid bodies and sketches come in, one body's feature history comes with them when every step matches, and a report says what did not come.
section: tasks
order: 89
keywords: freecad, open freecad, import freecad, coming from freecad, fcstd, .fcstd, open fcstd, import fcstd, feature history, sketches, pad, pocket, revolve, groove, pattern, mirror, fillet, chamfer, bring a project over, migrate
---

PartCraft opens FreeCAD files (`.FCStd`) as a new part. It reads the file with its own reader, and the file itself is not changed. PartCraft builds the result with its mesh kernel, so round faces are facets and **nothing you get is exact**. If you need exact faces, export STEP from the program that made the file.

## Open the file

1. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the `.FCStd` file. Or drop it on the 3D view.
2. PartCraft reads the file and shows a report before it opens anything. Read it. **Save this report as text** keeps a copy.
3. Choose **Open as a new part**. **Saved shapes only** makes the report again without a feature history. Cancel leaves your part as it was.

The new part is not saved yet. Use {{ui:Save}} to keep it as a PartCraft part.

## What comes in

- **Bodies.** Every solid the file shows comes in. A body without a history is its saved shape: a body made of triangles, like [a mesh body](topic:open-meshes). You can cut it, add to it, drill it and sketch on its flat faces.
- **Sketches.** Lines, arcs, circles and points come in on their planes. A relation or dimension is kept when the sketch solves with it without moving any point. The report counts the ones left out. Splines, ellipses and other conics do not come in.
- **One feature history**, when it matches. These steps can come as PartCraft features: pads, pockets (to a length, through all, to both sides or two lengths), revolutions, grooves, extrusions and revolutions of a sketch, linear and circular patterns, mirrors, and fillets and chamfers on straight edges between flat faces.

## How a history is checked

PartCraft rebuilds the history one step at a time. After each step it compares the result with the shape the file stored for that step: overall size, volume, area, number of pieces and through holes, and how far apart the two surfaces are. It allows only the difference that facets make (about 0.16 % of the body's size between the surfaces, and 0.6 % in volume). Very small details inside that allowance cannot be told apart, so check the sizes that matter to you.

If one step has no matching feature, or does not match, the **whole body comes as its saved shape**. The report names the step and says why. The sketches still come, so you can build the features again.

A PartCraft part holds one running solid, so at most one body has a history. It comes first in the tree, and the other bodies are added after it as saved shapes. Bodies that touch or overlap join into one.

## What does not come

- Colors, materials, the object tree, names of faces, and the groups objects were in.
- Formulas and spreadsheets. Every number is the value saved in the file.
- Holes made with the hole feature, up-to-face pads and pockets, tapers, sweeps, lofts, multiple transforms, boolean features and parts made by scripts or add-on workbenches. Their stored shapes come; their history does not. Nothing in the file is run.
- Fillets and chamfers on curved edges.
- Linked copies, assemblies and joints, drawing sheets, analyses, toolpaths, mesh and point objects, and datum planes, lines and points.
- Surfaces and shapes that do not close into a solid. The report lists each one.
- Shapes stored in the binary form instead of text.

## If something looks wrong

Compare the part's size and volume in the right panel with the original, and measure the places that matter. The report can say that gaps were closed, that faces were filled with flat triangles or that edges were taken as straight lines. Check those bodies with care, or ask for STEP and [open that](topic:import-step).

FreeCAD is named here only to say which files PartCraft opens. CadCraft is independent of the FreeCAD project and not affiliated with it or endorsed by it.

## Open report

The [Open report](topic:open-report) keeps what was read and what was left out with the part, and saves it as text or JSON.
