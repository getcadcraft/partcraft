---
title: The Open report: what a file from another program gave you
summary: After you open an STL, OBJ, 3MF, STEP or B-rep file, the Open report says what was read, what was left out and why, and what is wrong with the result (open edges, faces turned the wrong way, a size that does not look right). It is kept with the part and can be saved as text or JSON.
section: tasks
order: 89
keywords: open report, import report, what was left out, open edges, flipped faces, check, mesh, step, stl, obj, 3mf, command line, report, warnings, errors
---

Opening a file from another program is only half the job: the other half is knowing what arrived. The **Open report** lists it.

## When it shows

- **By itself**, right after the file is opened, when it holds at least one warning or error. A clean file opens without it.
- **On demand**: {{ui:File}} › {{ui:Open report}} shows the latest report of the part that is open. A part that was not made from such a file has none and says so.

## What is in it

- **The top**: the format, its version where the file states one, the file name, and counts: bodies, faces, triangles, points, colors.
- **The check of the result**: how many bodies are closed or open, how many edges are open, how many faces turn the wrong way, and the size of the box.
- **The items**: each is an error, a warning or a note. A file's own words are cut and shown as plain text. Examples: *1 body is open, 4 open edges*; objects of a 3MF that were left out because they are supports, not part of the solid; OBJ curves that PartCraft does not read; a size that looks wrong for the unit the file states.
- A reader that cannot tell what it left out says so: *this reader does not list what it leaves out*.

An item that has a place (the open edges, for example) is a button: click it, close the report, and a red cross marks the place on the part. The mark goes away when you open the next file.

## Keep it

{{ui:Save as text}} and {{ui:Save as JSON}} write the report next to your files. The latest report is also **saved in the part file**, so it travels with the part; an older file without one opens as before.

Opening a mesh repairs what it can (see [Open an STL, OBJ or 3MF as a solid body](topic:open-meshes)). The report still says what the file had: a hole that was filled is listed as an open body in the file, so you know the repair happened.

## From the command line

`partcraft report <file>` prints the same text for an STL, OBJ, 3MF, STEP or B-rep file, or the report kept in a part file, and exits 1 when there are errors, 0 otherwise. `--json` prints the object. See [Scripts and the command line](topic:scripts-and-cli). The assistant can read the open report of the part too.

## What it does not do

- It reads what the app's own readers know. It is not a check of every variant of every format.
- Warnings do not stop an open. The import box that already asks about units and the up axis stays as it was.
