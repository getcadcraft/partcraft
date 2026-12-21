---
title: The Open report: what a file from another program gave you
summary: After you open a file from another program (meshes, STEP, designs, drawings, boards), the Open report says what was read, what was left out and why, and what is wrong with the result (open edges, faces turned the wrong way, a size that does not look right). It is kept with the part and can be saved as text or JSON.
section: tasks
order: 89
keywords: open report, dxf, dwg, iges, 3dm, sldprt, fcstd, import report, what was left out, open edges, flipped faces, check, mesh, step, stl, obj, 3mf, command line, report, warnings, errors
---

Opening a file from another program is only half the job: the other half is knowing what arrived. The **Open report** lists it.

## Which files

Meshes (STL, OBJ, 3MF), STEP and B-rep, .3dm, IGES and the other files the conversion engine reads, a DXF opened as a sketch, a DXF or DWG with 3D content, .sldprt parts, .FCStd documents, .sc and .solidcraft designs opened as one part, and .kicad_pcb boards. A file that opens as an **assembly** keeps no Open report; its own import box says what came.

## When it shows

- **By itself**, right after the file is opened, when it holds at least one warning or error. A clean file opens without it.
- **On demand**: {{ui:File}} › {{ui:Open report}} shows the latest report of the part that is open. A part that was not made from such a file has none and says so.

## What is in it

- **The top**: the format, its version where the file states one, the file name, and counts: bodies, faces, triangles, points, colors.
- **The check of the result**: how many bodies are closed or open, how many edges are open, how many faces turn the wrong way, and the size of the box. A sketch has no solid body to check, and the report says so.
- **The items**: each is an error, a warning or a note. A file's own words are cut and shown as plain text. Examples: *1 body is open, 4 open edges*; objects of a 3MF that were left out because they are supports, not part of the solid; OBJ curves that PartCraft does not read; a size that looks wrong for the unit the file states.
- A reader that cannot tell what it left out says so: *this reader does not list what it leaves out*.

An item that has a place (the open edges, for example) is a button: click it, close the report, and a red cross marks the place on the part. The mark goes away when you open the next file.

For a part from another CAD program (Inventor, Fusion, CATIA, Creo, NX, Solid Edge, Alibre) the report also gives the **support level** of the format and how far it was tested ([what they mean](topic:file-formats#parts-from-other-cad-programs-support-levels)). It warns when bodies or shapes are missing, and when a part is more than 5 m across, which is how a unit read wrong shows. A file that is cut short does not open, so it has no report.

## Keep it

{{ui:Save as text}} and {{ui:Save as JSON}} write the report next to your files. The latest report is also **saved in the part file**, so it travels with the part; an older file without one opens as before.

Opening a mesh repairs what it can (see [Open an STL, OBJ or 3MF as a solid body](topic:open-meshes)). The report still says what the file had: a hole that was filled is listed as an open body in the file, so you know the repair happened.

## From the command line

`partcraft report <file>` prints the report for any file format PartCraft opens, or the report kept in a part file, with the format's support level, and exits 1 when there are errors, 0 otherwise (in the lab). `--json` prints the object. See [Scripts and the command line](topic:scripts-and-cli#formats-the-command-line-reads-and-writes), which also covers `partcraft convert`. The assistant can read the open report of the part too.

## A circuit board (.kicad_pcb) and its parts' models

A board opens as the board with its holes cut and a box for each part (edit each height in Parameters). Right after the report, PartCraft offers **Choose part models folder** (or **Choose model files**): pick the folder that holds the parts' STEP files. **Skip** is the default and keeps the boxes. A part takes the STEP file of the same name when there is one, else the VRML file (`.wrl`, then `.x3d`). The box that follows says how many parts came from each kind and which stayed boxes, and why. A VRML file does not say what its numbers mean: libraries usually write one unit as a tenth of an inch, so the start value is **2.54 mm per unit**, and the report offers **1 mm per unit** and **25.4 mm per unit**; changing it places the VRML models again in one undo step, and a note says when a model looks four times too large or too small. A VRML model keeps its colors but is a display mesh: it has no exact solid, so its faces cannot be picked as exact faces. Textures, links to other files (never opened), scripts and lines are not read.

- A footprint names its model by a path. PartCraft uses only the file **name**, without the folder, the variable in front of it and the extension: a `.wrl` entry matches a `.step` or `.stp` of the same name, and a `.wrl` or `.x3d` file of that name is read when there is no STEP file.
- The model's offset, scale and turn from the footprint are applied, for parts on the top side and on the back side (a back-side part hangs under the board). Each different file is read once and a copy is placed for each part, replacing its box.
- A report lists how many parts were placed as models and which stay boxes, with the reason for each (no model named, no file of that name chosen, a VRML file with no usable faces, not a closed solid, over a limit).
- Limits: a file up to 20 MB and 200,000 triangles, all files together up to 100 MB, at most 300 parts and 500,000 triangles placed as models. The rest stay boxes, and the report says so.
- **Undo** puts all the boxes back in one step. The models are saved in the part file.
- The order in which offset, scale and turn are applied, and the direction of the turn, follow the published file format but have not been checked against real boards: look at a part that sits turned or on the back side before you rely on it. The files you choose are read in your browser and do not leave your computer.

## What it does not do

- It reads what the app's own readers know. It is not a check of every variant of every format.
- Warnings do not stop an open. The import box that already asks about units and the up axis stays as it was.
