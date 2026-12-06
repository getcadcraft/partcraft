---
title: Open IGES, OpenUSD, Fusion, CATIA and other CAD files
summary: Open a part from another CAD program (IGES, OpenUSD, Fusion, CATIA, NX, Creo, ACIS, Alibre, IronCAD and more) as a solid body, and read what the report says came in and what did not.
section: tasks
order: 90
keywords: iges, igs, usd, usda, usdz, fusion, f3d, ipt, iam, catia, catpart, nx, creo, prt, solid edge, acis, sat, alibre, ironcad, open other cad, import, convert, conversion engine, another program, legacy
---

PartCraft opens files from other CAD programs with the CadCraft conversion engine. This is in the lab build for now. Open a file, and PartCraft reads it with the reader for its format, turns the solids into triangles, and shows the same report as for a STEP file. Your file is not changed and is never uploaded: the reader runs in your browser.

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
| Solid Edge | `.par`, `.psm`, `.asm` |
| ACIS | `.sat`, `.sab`, `.smt`, `.smb` |
| Creo View | `.pvz` |
| eDrawings | `.eprt`, `.easm` |
| Alibre | `.ad_prt` |
| IronCAD | `.ics` |

STEP, `.3dm`, `.FCStd` and SolidWorks files keep PartCraft's own readers. If PartCraft's own reader cannot read a STEP or `.3dm` file, the conversion engine tries it, and the report says so.

## What comes in

- **Solid bodies**, in millimeters, as bodies made of triangles. Round faces are facets, so **nothing you get is exact**. The part is a mesh body like [a STEP body](topic:import-step): cut it, add to it, drill it, sketch on its flat faces.
- An assembly's parts come in where they stand.

## What does not come

- The feature history, sketches, colors, names, materials and drawings. Export STEP from the program that made the file if you need more.
- Bodies that are only surfaces, curves or meshes. The report counts the bodies in the file and the solids it could show. A file with no solid bodies says so and nothing is added.
- Some readers have been tried on very few files. The report says how many public files each reader was tried on, and how many of those held solid faces. A file that does not open may be a case the reader has not met yet.
- IGES files that hold only surfaces, and OpenUSD files that hold only triangle meshes, open with no solids.

## When the numbers differ

PartCraft adds up the volume of the solids it shows and compares it with the volume the reader measures in the file. When the two differ by more than 1 %, the report says both figures. Check the sizes that matter to you before you rely on the part.

If the solids do not close into a watertight shell, the report says so and the file does not open: close the openings in the program that made the file, or export it again.
