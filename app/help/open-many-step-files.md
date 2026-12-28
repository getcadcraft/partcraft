---
title: Open many STEP files at once
summary: Pick many STEP files, a folder or a zip and open them into one project, each as a part or the parts of an assembly, with a progress list and a report of which files opened, opened with warnings or failed and why.
section: tasks
order: 90
keywords: step, stp, many files, batch, bulk, folder, zip, library, archive, project, import, assembly, product names, report, progress, open many, open all, migrate
---

{{ui:Open}} takes one STEP file at a time. For one file that holds an assembly it can also make an assembly, and it keeps the file's sub-assemblies: see [An assembly STEP](topic:import-step#an-assembly-step). **Open many STEP** takes as many as you have and makes **one assembly project** of them. Use it to move a library of designs over from another program: see [Bring your projects over as STEP](topic:bring-projects-over-as-step).

## Open the files

1. In the File group open the {{ui:Import}} menu and choose {{ui:Open many STEP}}. Or drop two or more `.step` or `.stp` files, or a `.zip`, on the 3D view.
2. Choose {{ui:Choose STEP files or a zip}} and pick the files. Or choose {{ui:Choose a folder}}: every STEP file and zip in it, and in the folders inside it, is added. In Studio the folder is chosen with the computer's own folder dialog. You can add more than once, or drop files on the dialog.
3. Type a **Project name** if you want one other than "Imported STEP files". Under **Part names**, choose what the parts are called: **Automatic**, **The solid's own name** or **The file's name**, see [Part names](topic:open-many-step-files#part-names). The choice is kept for next time.
4. Choose {{ui:Read the files}}. A list shows each file waiting, being read, and done, with a bar for the whole batch. {{ui:Stop}} ends it after the file being read; the files already read stay in the project.
5. Read the result. For each file it says **Opened**, **Opened with warnings** or **Failed**, and for a failure the reason. A file's line also gives its solids, faces and products, its warnings, and the assembly structure the file holds.
6. Choose {{ui:Open the project}}. The project opens as an assembly with every part in place. It is not a file yet: use {{ui:Save}} to keep it.

{{ui:Save the report}} downloads the same list as a CSV file, with every file and what happened to it, including the files that were left out because they are not STEP.

## What each file becomes

- **A file with one product** becomes one part, named after the product (or after the file or the solid when it names none).
- **A file with an assembly** becomes one part for each different product in it, and one placed copy for every place the file uses it. A screw used four times is one part with four copies. The copies are named "assembly name / part name".
- **The product's identifier** becomes the part number and its description the part description, so the parts list shows them: [Parts list, exploded views and moving parts](topic:assembly-bom-explode).
- **Two products with the same name** stay two parts.

Each part is a solid body made the way {{ui:Open}} makes one, see [Open a STEP file and build on it](topic:import-step). Parts the file does not tie together by joints stay where the file put them. The first part is the grounded one.

## Part names

| Choice | What a part is called |
|---|---|
| **Automatic** | The product's name in the file. When the file names none: the file's name for a file with one solid, else the solid's name |
| **The solid's own name** | The name the file gives the part's solid; the first solid when the part has several. A part whose solid has no name is named as Automatic names it |
| **The file's name** | The file's name without its ending. Several parts from one file are numbered (1), (2) and on, in the order the file has them |

The choice only changes names. It does not split a part: solids that belong to one product and are placed together stay one part. Placed copies are still named "assembly name / part name", with the chosen part name. Part numbers and descriptions do not change. Changing the choice after reading means reading the files again.

When an add-on reads the STEP files, each file is one part and there is no choice.

## What the report can say

| Result | What it means |
|---|---|
| Opened | Every solid in the file was built and is in the project |
| Opened with warnings | The file is in the project, and the warning says what to know: color records are not read, some faces could not be built, some bodies are open surfaces, a part is not a closed solid, or a copy is scaled or mirrored by the file |
| Failed: not a STEP file | The file does not start with the STEP header |
| Failed: cannot be read | The file is damaged or cut short, or it has no solid in it |
| Failed: too many parts | One project holds up to 200 different parts and 50,000 placed copies. The file that would pass that is left out |

## Limits

- Up to 500 files in one go. More are left out, and the report says so.
- A zip may hold up to 1.5 GB of files once unpacked. A damaged zip is one failed line, and the other files still open.
- One STEP file up to 300 MB.
- Colors, feature history, sketch constraints, joints, manufacturing setups and studies are not in a STEP file and do not come over.
- An assembly inside an assembly becomes the placed parts, in one level. The structure is listed in the report.
- Reading many large files takes time. The page stays usable between files, and {{ui:Stop}} works.
