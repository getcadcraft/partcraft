---
title: Open and save an OpenCASCADE BREP file
summary: Open a .brep file (the text B-rep of OpenCASCADE programs) as a solid body, and export the part as a .brep with its true faces and edges.
section: tasks
order: 88
keywords: brep, .brep, b-rep, opencascade, occt, freecad, text brep, import brep, export brep, cascade topology, exact solid, seam, pcurve
---

A `.brep` file is the text format of OpenCASCADE, the geometry kernel under FreeCAD and several other CAD programs. It holds the faces, edges and vertices of a shape with their true surfaces and curves. PartCraft reads and writes it with its own code, written from the format's published description.

## Open a .brep file

1. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the `.brep` file. Or drop it on the 3D view.
2. PartCraft reads it as it reads a STEP file ([Open a STEP file](topic:import-step)): the same box shows what it found ("BREP file: 1 solid, 6 faces, read as triangles"), how many triangles, anything left out, and whether the result closes. Choose the unit (the format has none: the numbers are taken as millimeters unless you say otherwise) and which way is up, then {{ui:Open as a body}}.

The faces are made from each edge's curve and the face's surface: flat faces, cylinders, cones, spheres, tori, B-spline and Bezier surfaces, surfaces of revolution and extrusion, and offset and trimmed surfaces. Placements (locations) are applied, so a compound of placed copies comes in with every copy in place; a solid with a closed void keeps the void. Flat faces, cylinders, cones, spheres and tori stay exact for the STEP and BREP export, as with a STEP file. Versions 1, 2 and 3 of the format are read, and so are files that carry triangulations.

What is not read: the binary form of the format (`.bin`-style files from OpenCASCADE's binary writer), parabolas, hyperbolas and offset curves as edges (such an edge is drawn straight, and the report says how many), and names, colors and assembly trees: a `.brep` file has none.

A file that is cut off reads as far as it goes, and the report says so. A file that is not a BREP file, or is damaged past reading, says why.

## Save a .brep file

Choose {{ui:Export}} then {{ui:BREP (OpenCASCADE B-rep)}}. The file downloads, in millimeters, **Z up** (as the STEP export). The status bar says, for example, "Exported Flange.brep (BREP, mm, Z up): 14 faces, 43 edges, 32 vertices; 11 seams added where a round face closes on itself, 10 edges split to meet them."

It is the same exact solid the exact STEP export writes: flat faces, cylinders, cones, spheres and tori on their true surfaces, with lines, circles, ellipses and fitted B-spline curves as edges ([Export](topic:export-files#for-other-cad-programs-step)). A `.brep` file also needs two things a STEP file does not:

- **A curve on every face** for every edge: where an edge is a line, a circle or an ellipse on a flat, cylindrical or conical face it is written exactly; elsewhere it is fitted to within 0.00001 mm.
- **Seams.** A whole cylinder, a cone to its point, a sphere or a torus is one face that closes on itself, and the format wants a seam edge there (and pole edges at a point). PartCraft adds them. A circle that has to meet a seam is cut at the seam's angle, so a neighboring face then has two arcs there. The status line counts both.

OpenCASCADE reads these files as valid closed solids. Two exceptions, said on the status line: a round face with a single loop that is not a cone's apex or a sphere's cap, or a piece of a torus, has no seam (another program may then call the shape invalid), and a part whose surface has folds of zero angle (some weldments) is not called valid by a strict checker.

With the {{ui:Exact Solids}} add-on on, a part the exact kernel built is written from that kernel's own solid (the status line says "from the exact solid"): true surfaces and edge curves, solids joined by no edges as separate solids. When the kernel cannot hand its solid over as plain topology (a fitted edge, a spline face), the status line says why and the file is written from the mesh kernel's model of the part: faces that have no true surface there become flat facets, so the file can be much larger.

BREP exports the part on screen, not an assembly. Assemblies export as STEP.

## Messages

| Message | What it means |
|---|---|
| "That is not an OpenCASCADE BREP file: it has no "CASCADE Topology" header." | The file is not the text BREP format. The binary form is not read |
| "The BREP file could not be read: its text is damaged (…)." | The file is damaged. Copy it again |
| "The BREP file is cut off before its shapes begin, so nothing could be read." | The file ends too early |
| "The file ends early: what came before was read, the rest is missing." | Some faces came in; check the body |
| "That BREP file is too big (over 300 MB) to open here." and the reader's other limits (faces, triangles) | Send the model in parts |

## Open report

The [Open report](topic:open-report) keeps what was read and what was left out with the part, and saves it as text or JSON.
