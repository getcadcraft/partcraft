---
title: File formats
summary: Every file PartCraft reads and writes, with extensions, units, axes and what each one keeps or loses.
section: reference
order: 40
keywords: formats, file types, extensions, usd, usdz, 3dm, ifc, bim, partcraft.json, partcraft-asm.json, stl, 3mf, obj, mesh, step, stp, brep, opencascade, ap242, dxf, r12, pdf, gltf, obj, iges, units, z up
---

| Format | Extension | Open | Save or export | Units | Up axis | Keeps |
|---|---|---|---|---|---|---|
| PartCraft part | `.partcraft.json` | Yes | {{ui:Save}} | mm | Y | The full history: sketches, relations, dimensions, features, suppression, rollback, curves setting, drawing settings and GD&T, STEP text imported in an earlier build |
| PartCraft drawing of an assembly (in the lab) | `.partcraft-drawing.json` | Yes | {{ui:New drawing file…}} in an assembly | mm | Y | The sheets, a link to the assembly file and a copy of the drawn lines and parts list; no parts. See [a drawing file of its own](topic:assembly-drawing#a-drawing-file-of-its-own) |
| PartCraft assembly | `.partcraft-asm.json` | Yes | {{ui:Save}} in an assembly | mm | Y | Every part (embedded), the copies and their positions, the joints |
| STL (binary or text) | `.stl` | Yes, as a solid body: [Open an STL, OBJ or 3MF](topic:open-meshes) | {{ui:STL, for 3D printing}} | mm (asked when opened) | Z | The solid's triangles only |
| 3MF | `.3mf` | Yes, as a solid body | {{ui:3MF, for 3D printing}} | mm (stated in the file) | Z | The solid as mesh objects (one for each body, or grouped as you choose), with colors and see-through |
| Presentation (in the lab) | `.pptx` | No | {{ui:Presentation (.pptx)…}} | the part's own units, as text | | Slides with pictures, sizes, mass and the parts list: [Presentation](topic:export-files#presentation-slides-of-a-part-or-assembly-pptx-in-the-lab) |
| FBX | `.fbx` | No | {{ui:FBX, with materials and names}} | mm (stated in the file) | Y | Names, normals, a material and (in an assembly) the placements |
| OBJ | `.obj` | Yes, as a solid body (faces only) | {{ui:OBJ, for renderers and other 3D programs}} (a zip with `.mtl` for two or more colors); also one file per part or body: [Print the parts of an assembly](topic:print-assembly-parts) | asked when opened; written in mm | Z or Y; written Y up (one file per part: Z up) | Names, normals, plain colors, placements |
| GLB (binary glTF 2.0) | `.glb` | No | {{ui:GLB (glTF), for web pages and game engines}} | meters (the glTF rule) | Y | Names, placements, normals, plain colors |
| PLY (binary) | `.ply` | No | {{ui:PLY, for scanning and research tools}} | written in mm | Y | Points, triangles, a color per point |
| STEP (AP203, AP214, AP242) | `.step`, `.stp` | Yes, as a solid body read as triangles (curved faces drawn as facets; the file's flat faces, cylinders, cones, spheres and tori are kept for exact export), or with exact surfaces in the Surfaces workspace: [Open a STEP file](topic:import-step) | | mm (from the file's unit) | Z, or Y if you say so | The solids and surface bodies, assemblies with every part in place; colors, and from AP242 the stored tolerances, when opened as a body (both 0.16, in the lab); no names or assembly tree |
| BREP (OpenCASCADE) | `.brep` | Yes, as a solid body read as triangles (curved faces drawn as facets; the file's flat faces, cylinders, cones, spheres and tori are kept for exact export): [Open and save an OpenCASCADE BREP file](topic:brep-files) | {{ui:BREP (OpenCASCADE B-rep)}} | mm (the format has none: asked) | Z, or Y if you say so | The solids, shells and faces with their placements and voids; no colors, names or assembly tree |
| `.3dm` | `.3dm` | Yes, as one solid body from its meshes and surfaces (saved render meshes, else tessellated): [Open a .3dm model](topic:open-3dm-files) | Yes, with exact surfaces, trims and solids (lab build): [Save and export files](topic:export-files) | From the file's unit | Z, or Y if you say so | Meshes, polysurfaces, extrusions and block placements as one body; no curves, colors, layers or names |
| .sc design | `.sc` `.solidcraft` | Yes, from the solids saved in the file, as an assembly or one part, built with the mesh kernel (faceted, not exact); the exact geometry can be saved as STEP: [Open a .sc design file](topic:open-sc-files) | No | mm | Z | Bodies with names and one color each, and the feature list to read; no editable history, sketches, joints or drawings. A file without saved solids shows only its feature list and imported files |
| SolidWorks part and assembly | `.sldprt` `.sldasm` | Yes, as a new part or assembly, built with the mesh kernel (faceted, not exact): [Open .sldprt and .sldasm files](topic:open-solidworks-files) | No | mm | Y | Solid bodies; an assembly's parts in their places when you also choose the part files; the feature list to read. No editable history, sketches, mates, colors or drawings. Not every file opens |
| FreeCAD | `.FCStd` | Yes, as a new part, built with the mesh kernel (faceted, not exact): [Open a FreeCAD file](topic:open-fcstd-files) | No | mm | Z | Solid bodies from their stored shapes, sketches, and one body's feature history when every step matches; no colors, formulas, assemblies or drawings |
| KiCad board | `.kicad_pcb` | Yes, as a new part: the board with its holes, a box or model for each part, and if you tick it the outer copper and solder mask as thin layers open at pads and bare vias: [A circuit board and its parts' models](topic:open-report) | No | mm | Y | Outline, holes, parts, the layer stack's thicknesses; no nets, silkscreen or paste |
| DWG and DXF, 3D content | `.dwg` `.dxf` | Yes, from R13 to 2018: 3D solids as bodies, 3D faces and meshes as mesh bodies, blocks as parts of an assembly, built with the mesh kernel (faceted, not exact): [Open a DWG or DXF with 3D content](topic:open-dwg-3d) | No | From the file's unit, or your pick | Z | The note under Open lists what came in and what was left out (2D content, solids that could not be read) |
| STEP AP242, exact | `.step` | | {{ui:STEP AP242 (exact solid)}} | part's | Z | One exact solid: flat faces, cylinders, cones, spheres and tori on their true surfaces, true circles and lines as edges; spline sides, modeled threads, bodies from mesh files and a STEP file's spline faces stay facets. The STEP to use for other CAD and CAM programs. Can carry the part's tolerances and dimensions as data (0.16, in the lab) |
| BREP, exact | `.brep` | | {{ui:BREP (OpenCASCADE B-rep)}} | mm | Z | The same exact solid as the exact STEP, as OpenCASCADE's text B-rep: true surfaces and edge curves, a curve on every face, seams where a round face closes on itself: [Open and save an OpenCASCADE BREP file](topic:brep-files) |
| STEP AP214, exact | `.step` | | {{ui:STEP AP214 (exact solid)}} | part's | Z | The same exact solid in the older AP214 schema, for programs that read only that |
| STEP AP203 edition 2, exact (in the lab) | `.step` | | {{ui:STEP AP203 (exact solid)}} | part's | Z | The same exact solid under AP203 edition 2, for a shop that takes only AP203 |
| STEP AP242, faceted | `.step` | | {{ui:STEP (faceted, mesh kernel)}} | part's | Y | A closed solid of flat faces: round surfaces as facets. For a program that refuses the exact file |
| STEP AP214, faceted | `.step` | | {{ui:STEP AP214 (faceted, mesh kernel)}} | part's | Y | The same solid in the older AP214 schema, for programs that read only that |
| STEP AP203 edition 2, faceted (in the lab) | `.step` | | {{ui:STEP AP203 (faceted, mesh kernel)}} | part's | Y | The same solid of flat faces under AP203 edition 2 |
| USD package | `.usdz` | Yes, as triangle bodies, through the conversion engine (lab build) | {{ui:USD package (.usdz)}} | m | Y (Z if chosen) | The solid with its material, volume and mass; an assembly with each part once and every copy placed: [Export as USD](topic:usd) |
| IFC 4 | `.ifc` | No | {{ui:IFC 4 (with every property)}} | mm | Z | The shape as triangles, the material, every parameter, the title block, quantities; an assembly's parts as types and its copies placed |
| DXF or DWG, as a sketch | `.dxf`, `.dwg` | Yes, as a sketch on a plane you choose: lines, arcs, circles, polylines, ellipses, splines, points, block copies; units from the file or your pick: [Open a DXF drawing as a sketch](topic:open-dxf-sketch) | | mm (from the file's unit) | The sketch plane's x, y | Text and binary DXF; no text, dimensions or hatches |
| DXF 2000, sketch or face | `.dxf` | No | {{ui:DXF 2000}} | mm | Sketch's or face's own x, y | The same as R12, with true splines (a sketch) and closed polylines (a face) |
| DXF R12, sketch | `.dxf` | No | {{ui:DXF of the sketch or flat face}} with a sketch selected | mm | Sketch's own x, y | Lines, true arcs and circles, points; layers PROFILE, CONSTRUCTION, POINTS |
| DXF R12, face | `.dxf` | No | {{ui:DXF of the sketch or flat face}} with a flat face picked | mm | Face's own x, y | The face's outlines: round holes as true circles, the rest as closed polylines (round edges as facets) |
| Outline for a laser | `.svg` `.dxf` | No | {{ui:Outline for a laser (SVG, DXF)…}} | mm, full size | The sketch's or face's own x, y; top view as on the Top plane | A sketch, a flat face or the top view, with true circles and arcs and optional stencil bridges (lab build): [Cut an outline](topic:laser-cutting#cut-an-outline-svg-dxf-and-stencil-bridges) |
| PDF drawing | `.pdf` | No | {{ui:Drawing (PDF): views, section, detail, GD&T}} | mm on an A3 sheet | | Front, top, right, isometric, section and detail views drawn from facets, hidden lines, overall sizes, GD&T symbols, title block |
| Drawing sheet | `.svg` `.dxf` `.dwg` | No | {{ui:SVG}}, {{ui:DXF}} or {{ui:DWG}} in the drawing's toolbar or panel | mm on the paper, full size | | The sheet as the PDF shows it; DXF and DWG are R2000 with a layer for each kind of line; several sheets as a zip |

A STEP or mesh file whose threads are modeled as grooves: [Find threads](topic:threads#find-threads-in-an-opened-file) lists and names them, and can make them plain with a thread note (in the lab).

## Parts from other CAD programs: support levels

PartCraft opens these with {{ui:File}} › {{ui:Open}} or by dropping the file on the window (lab build): [Open IGES, Inventor, Fusion, CATIA and other CAD files](topic:open-other-cad-files). Each comes in as a solid body made of triangles (an IGES file also **with exact surfaces**: [Open IGES or STEP with exact surfaces](topic:open-other-cad-files)), in millimeters, without history or sketches. The [Open report](topic:open-report) names the format, the version of the program that saved the file (when the file says it), the support level and how far the format was tested.

| Format | Extension | Support level | Testing | What to expect |
|---|---|---|---|---|
| Fusion design | `.f3d` `.f3z` | Bodies with colors | Good | Solid bodies. A part that comes out not quite closed is not opened as a body. A file that does not say its version is reported so |
| Solid Edge part and sheet metal | `.par` `.psm` | Bodies only | Partial | Some blend surfaces are not read: the bodies that are then only open surfaces are left out. Assemblies (`.asm`) have not been tried |
| Inventor part | `.ipt` | Bodies with names | Early | Solid bodies. Toleranced dimensions drawn in the part are read, and its tolerance frames and datums are listed ([how](topic:tolerances-on-the-part#toleranced-dimensions-of-ipt-and-prt-parts-016-in-the-lab)). Assemblies (`.iam`) have not been tried |
| CATIA V5 part | `.CATPart` | Bodies only | Early | Solid bodies; curves and open surfaces are left out |
| Creo part | `.prt` | Bodies only | Early | Some parts give only open surfaces and are refused; a part may come in 1000 times too large, and the report says so when it is more than 5 m across. Toleranced dimensions are read ([how](topic:tolerances-on-the-part#toleranced-dimensions-of-ipt-and-prt-parts-016-in-the-lab)). Creo assemblies have not been tried |
| NX part | `.prt` | Bodies only | Early | Solid bodies. Some parts come out not quite closed and are then not opened as a body; check the sizes that matter to you |
| Alibre part | `.ad_prt` | Bodies only | Early | Solid bodies |

**Support level** says what comes in, as seen on real files: **Bodies only**, **Bodies with names**, or **Bodies with colors**. No format here is read with its assembly structure proven or with its feature list.

**Testing**: **Good**: opened as solids on many real files. **Partial**: opens, with parts of the format left out on some files. **Early**: tried on only a few files; compare the result with the original. A file that is cut short (a broken download or copy) is refused and says so. A numbered Creo file name such as `part.prt.5` is opened by dropping it on the window.

Onshape works in the cloud and has no part file of its own: there is no file to read. Export STEP from it.

## The PartCraft files

Both are plain text (JSON). The solid is never stored: PartCraft rebuilds it from the history, so files stay small and always match the history.

- Each file has a version number. This build writes each part file with the lowest version that holds what it uses and opens every older version. A file from a newer PartCraft is refused with a message naming both versions. What is inside the files, what each version added and a JSON Schema to check a file: [The part file format](topic:part-file-format).
- Every value is checked when a file opens. Names lose control characters; numbers out of range, references to missing features and unknown feature kinds are refused with a plain reason.
- Do not edit these files by hand unless you know the format. A file that does not pass the checks will not open.
- A part with a large STEP solid imported in an earlier build can pass 50 MB, the most PartCraft opens as a part file (see [Troubleshooting](topic:troubleshooting#file-problems)).

### The checksum line (lab build)

A saved part or assembly begins with `"checksum": "sha256:…",`, the SHA-256 of the file without that line. PartCraft checks it when it opens the file: see [the checksum in a saved file](topic:files#the-checksum-in-a-saved-file-lab-build).

## Facets and exactness

STL and 3MF are always made of facets, at the **Curves** setting, and so is the face DXF except for round holes, which are true circles. The sketch DXF has true arcs and circles, because it comes straight from the sketch. This version builds every part with the mesh kernel, so the drawing's views (sections included) are faceted too. The exact STEP export is the exception: the kernel knows each face's true surface from the sketch (or from the STEP file a body was opened from), so round faces are written as true cylinders, cones, spheres and tori whatever **Curves** is set to (see [Export for printing, STEP and DXF](topic:export-files#for-other-cad-programs-step)).

## Not supported in this build

| Format | Status |
|---|---|
| IGES, OpenUSD, Fusion, Inventor, CATIA V5, NX, Creo, ACIS, Alibre, IronCAD, Solid Edge, Creo View, eDrawings (open) | Yes, as a solid body made of triangles (IGES also with exact surfaces), through the conversion engine (lab build): [Open IGES, Inventor, Fusion, CATIA and other CAD files](topic:open-other-cad-files). Millimeters. No history or sketches; names and colors only where the reader reads them (see the support levels); bodies that are only surfaces or meshes are left out; each reader's report says how far it was tested. Creo View and eDrawings files come in as triangle shapes. Support levels: [above](topic:file-formats#parts-from-other-cad-programs-support-levels). |
| IGES saving | Yes, through the conversion engine (lab build): [Save IGES](topic:open-other-cad-files) |
| Opening glTF or PLY; Parasolid (in or out); ACIS saving | Not built |
| DWG | Written as a drawing sheet: from [the drawing](topic:drawing-pdf), and in [the variant pack](topic:variant-pack) for each configuration. Read as 3D: [Open a DWG or DXF with 3D content](topic:open-dwg-3d). No 3D export; for outlines export DXF; every CAD program opens R12 DXF |
| Assembly STEP | Not built yet. Export each part as exact STEP; STL, 3MF, FBX, GLB, OBJ, PLY and the bill of materials export from an assembly |
| Other programs' native part and assembly files (except `.3dm`, which opens as one body, FreeCAD `.FCStd`, which opens as a part, `.sc` / `.solidcraft` designs, which open from their saved solids, `.sldprt` / `.sldasm`, which open as bodies made of triangles, and the formats of the conversion engine in the first row) | Not built |

See [What is not built yet](topic:not-built-yet).
