---
title: Open .sldprt and .sldasm files
summary: Bring a .sldprt part or a .sldasm assembly into PartCraft. The shapes come in as bodies made of triangles, an assembly's parts come in where the file placed them, and a report says what did not come.
section: tasks
order: 89
keywords: sldprt, sldasm, .sldprt, .sldasm, open sldprt, import sldprt, open assembly, native file, parts, assembly, feature list, configuration, bring a project over, migrate
---

PartCraft opens SolidWorks part files (`.sldprt`) and assembly files (`.sldasm`) with its own reader. No other program is needed, and your file is not changed. The file stores the exact shape. PartCraft reads it and turns every face into triangles for its mesh kernel, so **nothing you get is exact**. If you need exact faces, export STEP from the program that made the file.

## Open a part

1. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the `.sldprt` file. Or drop it on the 3D view.
2. PartCraft reads the file and shows a report before it opens anything. Read it. **Save this report as text** keeps a copy.
3. Choose **Open as a new part**. Cancel leaves your work as it was.

The new part is not saved yet. Use {{ui:Save}} to keep it as a PartCraft part.

## Open an assembly

An assembly file holds where its parts go, not their shapes. You need the part files too.

1. Open the `.sldasm` file. The report lists the files it still needs.
2. Choose **Choose the part files** and select them, all at once if you like. Include the files of any sub-assembly the report names. A file is matched by its name.
3. PartCraft makes the report again. Choose **Open as a new assembly**. You can open it with files still missing; the report says what is left out.

Each part comes once, and every place it is used is a part of the assembly in that position. **Mates do not come in**, so there are no joints and nothing moves with anything else. Add [joints](topic:build-assembly) where you need them.

## What comes in

- **Bodies.** Each solid body becomes a body made of triangles, like [a mesh body](topic:open-meshes). You can cut it, add to it, drill it and sketch on its flat faces. Flat faces, cylinders, cones, spheres and tori keep their true surface beside the triangles. Bodies in one part that touch or overlap join into one.
- **Positions and size.** Everything comes in millimeters, with Y up, at the same coordinates as in the file.
- **One configuration.** For a part, the configuration that was active when the file was saved, when the file holds its shape. For a part in an assembly, the configuration the assembly uses, when the part file holds its shape. The report says when another one was used.
- **The feature list, to read.** Many files list their features by name, type and dimension values, and the report shows that list. It is a reference only. PartCraft does not read what each feature is built from (its sketch, faces or edges), so **there is no feature history to edit**. The values are in the file's own units, and the order can differ from the feature tree.

## What does not come

- An editable feature history, sketches, relations, equations and design tables.
- Mates. Mirrored or scaled components are left out of an assembly.
- Suppressed and hidden components. The report counts them.
- Colors, materials, custom properties, drawings (`.slddrw`) and pictures.
- Surface bodies that do not close into a solid, wires and sketch geometry.
- Files cannot be saved back as `.sldprt` or `.sldasm`. To send a part back, see [Move parts to and from other part modelers](topic:solidworks-exchange).

## Which files work

PartCraft's reader was built from the files themselves and from the published description of the Parasolid XT geometry data inside them. It was tried on public sample files: parts last saved from 2015 to 2026, one older part of a different file layout, and a small number of assemblies. **Not every file opens.** In that set, 9 of 139 parts did not open (they come from three designs), because PartCraft could not close a body into a solid. Complicated curved faces are the usual trouble. When a body cannot be made into a solid, PartCraft leaves it out and says so rather than guess. Where a file shipped with a STEP copy of the same part, the sizes and volumes usually agreed within half a percent, but not in every case.

When a file does not open, or the report says that faces were filled or gaps closed:

1. Compare the part's size and volume in the right panel with the original, and measure the places that matter.
2. If they differ, export STEP from the program that made the file and [open that](topic:import-step).

A part with many threads or other long curved faces can take a minute or more to read, and the page does not respond while it works. PartCraft stops a part that takes too long and says so.

SolidWorks is named here only to say which files PartCraft opens. CadCraft is independent of Dassault Systèmes and not affiliated with it or endorsed by it. PartCraft uses none of its software. SolidWorks is a registered trademark of Dassault Systèmes.

## Open report

The [Open report](topic:open-report) keeps what was read and what was left out with the part, and saves it as text or JSON.
