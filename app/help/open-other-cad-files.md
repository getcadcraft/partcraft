---
title: Open IGES, OpenUSD, Fusion, CATIA and other CAD files
summary: Open a part from another CAD program (IGES, OpenUSD, Fusion, CATIA, NX, Creo, ACIS, Alibre, IronCAD, Solid Edge, Creo View, eDrawings) as a solid body, and read what the report says came in and what did not.
section: tasks
order: 90
keywords: iges, igs, usd, usda, usdz, fusion, f3d, ipt, iam, catia, catpart, nx, creo, prt, acis, sat, alibre, ironcad, solid edge, par, psm, asm, creo view, pvz, edrawings, eprt, easm, open other cad, import, convert, conversion engine, another program, legacy
---

PartCraft opens files from other CAD programs with the CadCraft conversion engine. This is in the lab build for now. Open a file, and PartCraft reads it with the reader for its format, turns the solids into triangles, and shows the same report as for a STEP file. Your file is not changed and is never uploaded: the reader runs in your browser.

While a file is read, a panel over the drawing says that the reader for its type is being set up, shows the step now running and the time so far, and has **Cancel**. It can take a while, longer the first time for a format, when the reader downloads. Exporting IGES shows the same panel. Creo and Solid Edge both use `.asm` for assemblies: the first bytes of the file decide which reader gets it.

## Open the file

1. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the file. Or drop it on the 3D view.
2. The first time you open a format, PartCraft fetches that format's reader. The busy note shows the download. A reader is a few megabytes and is kept by the browser, so the next file of that format starts faster.
3. Read the report. It says how many solids came in, what the reader leaves out, and how far that reader has been tested.
4. Choose **Open as a body** (or **New part** or **Add to this part** when a part is open; the list also offers cutting and intersecting). Choose Cancel to leave your part as it was.

## Formats

| Program | Extensions |
|---|---|
| IGES | `.igs`, `.iges` |
| OpenUSD | `.usd`, `.usda`, `.usdc`, `.usdz` |
| Fusion | `.f3d`, `.f3z` |
| Inventor | `.ipt`, `.iam` |
| CATIA V5 | `.CATPart` |
| NX and Creo | `.prt` |
| ACIS | `.sat`, `.sab`, `.smt`, `.smb` |
| Alibre | `.ad_prt` |
| IronCAD | `.ics` |
| Solid Edge | `.par`, `.psm`, `.asm` |
| Creo View | `.pvz` |
| eDrawings | `.eprt`, `.easm` |

STEP, `.3dm`, `.FCStd` and SolidWorks part files keep PartCraft's own readers. If PartCraft's own reader cannot read one of them, the conversion engine tries it, and the report says so.

## Save IGES

{{ui:Export}} > **IGES (.igs)** writes the part as IGES (lab build). PartCraft makes its STEP, the conversion engine writes that as IGES, then reads the file back and compares the faces and the volume. The status line says whether they match.

## Save other CAD formats

{{ui:Export}} also writes the part, with your edits, as **FreeCAD (.FCStd)**, **SolidWorks part (.sldprt)**, **Fusion design (.f3d)** and **USD with B-rep data (.usda)** (lab build). (**.3dm** is written by PartCraft itself: [Save and export files](topic:export-files).) PartCraft makes its STEP, the new file is written from that, read back, and its faces and volume compared. The feature history, colors and materials are not written.

- A FreeCAD document was checked by opening PartCraft's files in FreeCAD.
- **SolidWorks and Fusion files have not been opened in those programs.** Only CadCraft's own reader has read them.
- The USD file is a triangle mesh, which USD programs read, with the B-rep surfaces stored beside it in a form Pixar's current library does not know; it was checked with that library only.
- If you try one, please [tell us whether it opened](https://getcadcraft.com/share-testfiles?tag=cvt-write). It helps either way.
- When a writer cannot write every face in its exact form, the file is written as flat facets and the status line says so. When even that loses faces or volume, a box says what is missing and asks before anything is saved.
- A part that was itself opened from a mesh or from another CAD file is made of triangles, so what is written is flat facets.
- An assembly is not written this way: export each part.

PartCraft's own **USD (.usdz)** export (triangles) is unchanged.

## Get the opened file back, unchanged

{{ui:Export}} > **Original file, unchanged** saves the CAD file you opened again, byte for byte, under its own name. Nothing is converted, so **your changes are not in it**. PartCraft keeps the file only until the page is closed or reloaded, and not inside a saved part: after that, open the file again.

## Save the opened file as IFC

For a file the conversion engine opened, {{ui:Export}} > **IFC from the opened file (conversion engine)** writes it as IFC 4 from the engine's own model of the file (lab build). The writer is the same for every format in the table below, and for STEP, `.3dm`, `.FCStd` and SolidWorks files the engine had to read.

- It is the file as it was read: changes you make after opening are not in it. PartCraft's own **IFC 4** export writes the part as it is now.
- Every body is one element. Bodies made only of flat and cylindrical faces are written as **exact faces**. Every other body is written as triangles: **closed triangles**, or **open triangles** when gaps remain (do not rely on a volume taken from those).
- A box after saving says how many parts were written each way. In the file, each element's property set `CadCraft_Convert` says the same.
- The button appears once a file has been opened through the engine. After a reload, open the file again first.

## What comes in

- **Solid bodies**, in millimeters, as bodies made of triangles. Round faces are facets, so **nothing you get is exact**. The part is a mesh body like [a STEP body](topic:import-step): cut it, add to it, drill it, sketch on its flat faces.
- An assembly's parts come in where they stand.

## Support levels

Each of Fusion, Solid Edge, Inventor, CATIA V5, Creo, NX and Alibre has a support level (what comes in) and a testing mark (Good, Partial or Early). The import box and the [Open report](topic:open-report) name both, with the version of the program that saved the file when the file says it: [the table of levels](topic:file-formats#parts-from-other-cad-programs-support-levels).

## Open IGES or STEP with exact surfaces

{{ui:File}} › {{ui:Open}} of an IGES or STEP file shows the import box it always did, with one more button, **With exact surfaces**. It puts the file's faces into the Surfaces workspace on their true surfaces instead of making one body of triangles. The same read is used by {{ui:Import…}} in the Surfaces panel when its own reader cannot take an IGES file whole (the answer "holds no B-spline curve or surface") or refuses a STEP file. One Undo step takes the whole import back. With the {{ui:Exact Solids}} add-on on it is the main button of the box for a STEP file. In a STEP assembly every part comes in where the file places it, a part used twice twice.

What comes in:

- **Faces** on planes, cylinders, cones, spheres, tori and B-spline surfaces, each with its trim. A hole stays a true cylinder of the file's diameter, not facets.
- **Solids**: faces that close come in as a solid, so it can be used in Subtract, Union and Intersect with another solid, made part of the part, and written by {{ui:Export}} › {{ui:STEP}} with its true surfaces (a cylinder is written as a cylinder).
- **Sizes** in millimeters: the file's unit is converted (an inch file is multiplied by 25.4).
- **Limit of making it part of the part:** when you make the solid part of the part (Bake), it becomes a body of triangles, so the part's own {{ui:Export}} › {{ui:STEP}} writes facets. To keep the cylinders, export STEP or IGES from the Surfaces panel instead.

What is left out, and said:

- A face on a kind of surface the reader does not know, or a face that will not read, comes in no further. The rest comes in as separate exact faces, and the status line and the [Open report](topic:open-report) say "Read with exact surfaces: n faces, m left out." Faces that do not close are not called a solid.
- A STEP file made only of flat facets, which is what PartCraft writes when the status line says so, has no exact surfaces to read. A box says that the file cannot be read with exact surfaces, and why. When its facets close, {{ui:Open as a body}} in that box opens it as a body of triangles instead.
- The panel's limits: 5,000 curves and surfaces in one set, and 500 faces sewn into one solid (a larger solid stays as separate faces). The count over the limit is said.
- Trims come in as fine polygons drawn on the exact surface, as every trim in the Surfaces workspace is. They are not exact trim curves.
- The feature history, sketches, colors and names are not carried (the same as for the triangle body).

An IGES file is read through the conversion engine (the same reader that makes the triangle body; a first open downloads its reader, and a panel over the drawing has **Cancel**). A STEP file is read by PartCraft's own STEP reader and goes through the engine only if that reader refuses it. A file that cannot be read at all says so, and the triangle body is still offered.

## What does not come

- The feature history, sketches, materials and drawings, and names and colors except where the reader reads them. Export STEP from the program that made the file if you need more.
- Bodies that are only surfaces, curves or meshes. The report counts the bodies in the file and the solids it could show. A file with no solid bodies says so and nothing is added.
- Some readers have been tried on very few files. The report says how many public files each reader was tried on, and how many of those held solid faces. A file that does not open may be a case the reader has not met yet.
- Some Solid Edge parts have blend surfaces that are not read, so faces are missing and the body may be left out. Creo View and eDrawings files come in as triangle shapes. Compare anything that opens with the original.
- A file that is cut short (a broken download or copy) is refused and says so.
- IGES files that hold only surfaces, and OpenUSD files that hold only triangle meshes, open with no solids.

## When the numbers differ

PartCraft adds up the volume of the solids it shows and compares it with the volume the reader measures in the file. When the two differ by more than 1 %, the report says both figures. Check the sizes that matter to you before you rely on the part.

If the solids do not close into a watertight shell, the report says so and the file does not open: close the openings in the program that made the file, or export it again.

## Open report

The [Open report](topic:open-report) keeps what was read and what was left out with the part, and saves it as text or JSON.
