---
title: Several files: one parts list and one export run
summary: Pick part and assembly files, a folder or a zip, then make one parts list over all of them or write STEP, 3MF, STL, drawing PDF, DXF and flat outlines for every one in one run.
section: tasks
order: 108
keywords: several files, many files, project parts list, combined bill of materials, bom over several assemblies, export all, batch export, export many parts, step, 3mf, stl, drawing pdf, dxf, flat pattern, folder, zip, csv, used in, quantities
---

## What you'll do

Get **one parts list** for a project of many designs, or **write their files** for all of them, without opening each file.

## Pick the files

1. Choose {{ui:File}} › {{ui:Several files…}}.
2. Click {{ui:Pick files…}} or {{ui:Pick a folder…}}, or drop files on the window. Part files (`.partcraft.json`), assembly files (`.partcraft-asm.json`) and zips of them are taken. With {{ui:With sub-folders}} ticked, a folder's sub-folders are read too.
3. Each design is listed with its kind and a tick. Untick the ones to leave out.

Every design is read and built in the background, one after another. The document you have open is not changed.

## Parts list

Click {{ui:Parts list}}. The table has one row for each part: part number, name, material, mass each, the quantity in each design, the total, and the designs it is **used in**. Click a column heading to sort.

- A part file counts as one of itself. An assembly gives its parts the way its own [bill of materials](topic:assembly-bom-explode) does, at every level of sub-assembly, with its marks for parts left out.
- Rows with the same **part number** are added together. With no part number, rows are added together when they are the same part: the same name, the same features and the same material. A part that was changed in one place is listed on its own. A number typed in one assembly's list is not in the part's own file, so the two stay apart: give the part its number in [Part properties](topic:part-properties).
- A part with no material set in the assembly takes the material set on the part itself. When a row's parts have different masses, the mass each is left empty and the total still adds them.

{{ui:Save CSV}} saves the table with the columns of the assembly's parts list, then "Used in" and one quantity column for each design. The list is saved as CSV only.

## Export all

1. Tick the formats: **STEP**, **3MF**, **STL**, **Drawing PDF**, **Drawing DXF**, **Flat outline DXF** (sheet metal parts).
2. Set the **file names**. `{name}` is the design, `{config}` its active configuration, `{rev}` its drawing revision, `{format}` the file ending. The default is `{name}.{format}`. Names that repeat are numbered, and in a folder nothing that is already there is written over.
3. Choose {{ui:One zip}} or {{ui:Into a folder}} (Studio, or a browser that can write to a folder).
4. Click {{ui:Export all}}.

Each file is written the way the {{ui:Export}} menu writes it, with no question asked: reference bodies are left out, and a 3MF keeps colors by your last choice. A design with no drawing is listed as skipped for the drawing formats. A sheet set of several pages gives one DXF file per sheet.

**STEP.** A part's STEP is exact when the Exact Solids add-on built it. Without it, the mesh kernel writes true surfaces where it knows them and facets elsewhere. An assembly's STEP is faceted (triangles, one solid per copy) unless the exact kernel is in use. The line under each file says which was written.

## Progress, Cancel and the report

Each file shows **waiting** and **working**, then **written**, **written with a warning** or **failed** with the reason (a parts list says **done**). A file that cannot be read or built is reported and the run goes on. {{ui:Cancel}} stops after the file being worked on and keeps what was written. {{ui:Save report}} saves what happened to every file as text.

## Limits

- A choice of configuration per design is not offered: each design is taken as it was saved.
- There is no run on a schedule.
- Designs that need an add-on that is switched off are reported as failed or with a warning.
- It has not been tried with more than a hundred designs, or with very large assemblies.

## Which to use

For every **configuration of one part**, use the [variant pack](topic:variant-pack). For one zip of the **open** part or assembly with its drawings and copies, use [Save a package](topic:export-files#save-a-package-everything-in-one-zip-file).
