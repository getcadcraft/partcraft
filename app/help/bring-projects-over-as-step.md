---
title: Bring your projects over as STEP
summary: How to export a library of projects from your old mechanical CAD program as STEP files, open them all in PartCraft in one go, what arrives (solids, assembly placement, product names), what does not (feature history, sketch constraints, manufacturing setups, studies), and how to carry on from there.
section: switching
order: 11
keywords: switching, migrate, move over, bring projects, export step, bulk export, many files, batch, library, archive, step, stp, zip, folder, assembly, what comes over, what does not, history, timeline, constraints, cam, simulation
---

You have a library of projects in another mechanical CAD program and want to carry on in PartCraft. The way over is **STEP**, the neutral file every such program can write. PartCraft opens STEP files, many at once, into one project. This page says how to export them, what arrives, what does not, and how to carry on.

:::note
PartCraft does not read the archive files of other CAD programs. Their formats are closed and nothing here reads them. If your program saves its own archive files, export STEP from it first.
:::

## 1. Export your projects as STEP

Most programs have an Export or Save a copy command that writes STEP, and many also have a batch export, a script or an add-in that writes a whole folder of designs at once. If you use Fusion, its own help describes its export; we have not checked its menus here, so follow its help and treat the points below as the part that matters to PartCraft.

- **One assembly, one STEP file.** Export an assembly as a single STEP file with its parts inside. PartCraft then keeps where each part sits and the names the file gives them.
- **Pick AP214 or AP242 when the program offers a choice.** AP203 opens too, but the later ones carry assembly names more reliably.
- **Check the unit.** STEP files say their own unit, and PartCraft converts to millimeters. Open one file first and check that its size is right before you export a hundred.
- **Keep the files together.** Put them in one folder, or zip the folder. Subfolders are fine.
- **Export a part once.** A part that appears in five assemblies comes over inside each assembly. Export it alone as well if you want it as a part of its own.

## 2. Open them all in PartCraft

Choose {{ui:Open many STEP}} in the {{ui:Import}} menu of the File group, or drop two or more STEP files (or a zip) on the 3D view. Pick files, a folder or a zip, name the project, and choose **Read the files**. The steps are in [Open many STEP files at once](topic:open-many-step-files).

You get one assembly project. Each file becomes a part, or the parts of an assembly. A result list says, for every file, whether it opened, opened with warnings, or failed and why.

To keep the exported STEP files in a project folder, choose the folder in Documents, make its project file, and use {{ui:Add files to the project…}}: the files are copied in, none is replaced, and the project file names them. See [The project file](topic:documents-walkthrough#the-project-file).

## What arrives

| In your old program | In PartCraft |
|---|---|
| Solid bodies | Solid parts. Flat faces stay flat, and the file's cylinders, cones, spheres and tori are kept for an exact STEP export. Curved faces are drawn as small flat facets, the same as in [Open a STEP file](topic:import-step) |
| Assembly placement | Each part sits where the file puts it, with one instance for every place it is used |
| Product names | The part names, and the instance names, as "assembly name / part name". The product's identifier becomes the part number and its description the part's description |
| The assembly tree | Listed in the result for each file. The levels are flattened to the placed parts, because this version has no assembly inside an assembly |
| Units | Converted to millimeters |

## What does not arrive

| In your old program | In PartCraft |
|---|---|
| Feature history, the timeline | Not in a STEP file. Each part is a body with no history of its own |
| Sketches and sketch constraints | Not in a STEP file. Sketch again on the body's flat faces |
| Parameters and equations | Not in a STEP file. Add your own: [Drive a part with parameters](topic:parameters) |
| Joints, mates and motion | A STEP file holds placement, not how parts move. Add joints again |
| Colors and appearances | Not read. A file that has color records opens with a warning that says so |
| Manufacturing setups and toolpaths | Not in a STEP file. Set them up again in Manufacture |
| Simulation studies and loads | Not in a STEP file. Set them up again in Simulation |
| Drawings | Not in a STEP file. Make new ones from the part: [Make a drawing](topic:drawing-pdf) |
| Tolerances and notes in the file (PMI) | Not read |

## Carry on from the body

You cannot change the sizes an imported body was made with, because the file does not say how it was made. You can build on it:

- **Direct edits.** Sketch on a flat face and {{ui:Cut}} a pocket, {{ui:Extrude}} a boss, drill with {{ui:Hole}} at sketch points, round straight edges with {{ui:Fillet}}. See [Open a STEP file and build on it](topic:import-step) and [Extrude a boss and cut through it](topic:extrude-and-cut).
- **Re-add the features you want to keep editing.** Rebuild the parts you will change often from sketches and features, with parameters. Keep the imported body for the parts you will only use.
- **Join the parts again.** Open the project, use {{ui:Joint}} between the parts that move: [Build an assembly with joints](topic:build-assembly). Parts the joints do not reach stay where the file put them.
- **Check the result.** {{ui:Clash}} finds overlaps, and the parts list gives a bill of materials: [Parts list, exploded views and moving parts](topic:assembly-bom-explode).
- **Find your usual commands.** [Find your usual commands](topic:commands-where-to-find-them) lists the common commands of a parametric modeler and where they are here.

## If a file does not open cleanly

- **Failed, not a STEP file.** The file does not start with the STEP header. Check that the export finished and that you did not pick a zip of something else.
- **Opened with warnings.** The warning says what was left out: faces that could not be built, bodies that are surfaces, or a part that is not a closed solid. A part that is not closed says so when it builds. Export it again from the old program with its bodies joined.
- **Too many parts.** One project holds up to 200 different parts. A file that would pass that is left out, and the others stay. Open it on its own, or split the export into several folders.
