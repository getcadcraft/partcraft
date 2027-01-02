---
title: Open a .sc design file
summary: Open a SolidCraft design (.sc or .solidcraft) in PartCraft. Every finished body comes from the exact solids saved in the file, with its name and color, as an assembly or as one part, and you can save the exact geometry as STEP.
section: tasks
order: 90
keywords: sc, .sc, solidcraft, .solidcraft, open sc, import sc, workshop, design file, open a downloaded design, exact step, assembly, bodies, colors
---

PartCraft opens SolidCraft design files (`.sc` and `.solidcraft`) with its own reader. A `.sc` file can keep every finished body exactly, beside its feature list. PartCraft reads those saved solids, so it does not have to rebuild the design. The file itself is not changed.

PartCraft ships with the mesh kernel, so **what you see and what the PartCraft document holds is triangles**. They are close to the exact faces but they are not exact. The exact geometry can go out as STEP.

## Open the file

1. Choose {{ui:Open}} or press {{key:Mod+O}}, and pick the `.sc` or `.solidcraft` file. Or drop it on the 3D view.
2. The bodies appear as they are made, and then a report opens. Nothing has replaced your work yet.
3. Choose how to open it:
   - **Open as an assembly** (for a design with more than one body). Each body is its own part, with its name and color. Bodies hidden in the design stay hidden. Click a part in the list and use **Show this part** to show or hide it.
   - **Open as one part**. The shown bodies are added into one solid. Bodies that touch or overlap join, and names of the separate solids and their colors are not kept.
   - **Cancel** leaves your work as it was.

The result is not saved yet. Use {{ui:Save}} to keep it.

## How close it is

The report says the tolerance. Each body's triangles stay within about 1/5000 of the body's size of its exact faces, never looser than 0.2 mm and never tighter than 0.001 mm, and they turn about 6 degrees at most from one to the next along curves. Smaller bodies get finer triangles. Each body is checked to be closed. A face or a body that cannot be made is **named in the report**. It is never dropped without saying so.

Volumes and areas that PartCraft shows are those of the triangles, so they are a little different from the exact ones.

**Save exact STEP**, in the report, writes the exact geometry: the numbers the file holds, as an AP242 STEP file in millimeters, with body names and colors. Use it to take exact faces to another program. A body whose geometry STEP cannot hold exactly is left out of the STEP file, and PartCraft tells you how many.

The side of a coil or of a modeled thread is kept in the file as a rule (a shape swept along a screw line) with a spline surface beside it. PartCraft shows that spline surface and writes it to the STEP file. On the coils we measured, 20 to 40 mm across, it was within 0.002 mm of the rule.

## What comes in

- **Every finished body** saved in the file, in its place, also each copy of a component that is placed more than once.
- **Names** of bodies, and **one color per body**.
- **The feature list**, to read in the report. **Save this report as text** keeps it.

## What does not come

- An editable feature history. The features are listed; they do not become PartCraft features. You can add new features to the part of one body.
- Sketches, parameters, joints, drawings, named views, section views and render settings.
- Colors of single faces, see-through colors and physical materials. The report says when the design has them.
- The PartCraft document keeps triangles in 32-bit numbers, beside the true plane, cylinder, cone, sphere and torus faces. Keep the original file or the STEP file if you need the 64-bit geometry.

## Files with no saved solids

Some files hold only the feature list: the plain text form of a design, which most `.solidcraft` files are, and packages saved without their saved model. PartCraft does not rebuild such a feature list, so **it cannot show the finished design**. It says why and shows the feature list. If files were imported into the design (STEP or meshes), **Open the imported files** brings them in. They are what went into the design, not the finished result.

To get the finished solids, save the design as a `.sc` package in a current version of the program that made it, then open that file.

PartCraft reads the body layout that SolidCraft 0.68 writes (the newest version we tried) and the one before it. Saved solids in any other layout are not shown, and the report names the layout. Saved solids that do not match the file's feature list, by their checksum, are not shown either.

## Limits

- A file up to 600 MB. An assembly up to 2,000 bodies.
- Very large designs need memory: your browser may take a while.

SolidCraft is named here only to say which files PartCraft opens. CadCraft is independent of the SolidCraft project and not affiliated with it or endorsed by it.

## Open report

The [Open report](topic:open-report) keeps what was read and what was left out with the part, and saves it as text or JSON.
