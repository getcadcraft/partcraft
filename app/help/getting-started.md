---
title: Get started with PartCraft
summary: What PartCraft does today, what your browser needs, and a first part in ten minutes, from sketch to saved file.
section: start
order: 10
keywords: start, first run, quick start, introduction, tutorial, first part, plate, parametric, part modeler, list of files, file list, CSV, spreadsheet, file register
---

PartCraft is the parametric part and assembly app of the CadCraft family. You draw a 2D sketch, tie it down with relations and dimensions, turn it into a solid with features such as extrude, revolve and hole, and change any number later: the part rebuilds from its history. Parts then go into assemblies, where joints place them and let you check the motion.

What this build does:

| Job | What you get |
|---|---|
| Sketches | Lines, rectangles, circles, arcs, points and centerlines, with relations and dimensions, and a live state: under, fully or over defined |
| Solid features | Extrude, cut, revolve, revolved cut, simple and counterbored holes, linear and circular patterns, mirror, fillets and chamfers on straight edges between flat faces, and shells and drafts on flat faces. Sweeps and lofts with the Exact Solids add-on switched on. For the rest that needs an exact kernel see [What is not built yet](topic:not-built-yet) |
| History | Edit any feature's numbers, suppress, roll back, reorder and delete, with undo |
| Assemblies | Parts joined by rigid, revolute and slider joints, a clash check and a motion check |
| Drawings | One or more sheets with front, top, right and isometric views, sections, details, auxiliary, broken and flat pattern views you can move, overall sizes, datums, feature control frames and surface finish symbols, exported as PDF |
| Files | Its own part and assembly files; STL, 3MF, exact STEP, DXF and PDF out |

Everything runs in your browser, on your computer. **Nothing is uploaded.** See [Files: open, save and export](topic:files) for where files go.

## What you need

- A current Chrome, Edge, Firefox or Safari with **WebGL** (3D graphics) and **WebAssembly** turned on. Both are on by default. The solid geometry is built by a WebAssembly mesh kernel that loads with the app: see [The mesh kernel](topic:solid-kernels).
- A mouse is easiest. A trackpad works, and touch screens work for viewing and simple sketching: see [Trackpad, touch and small screens](topic:trackpad-and-touch).
- A screen at least 1280 pixels wide shows the whole toolbar in one row. Narrower windows scroll the toolbar sideways; on a phone the panels open as sheets from a bar at the bottom.

More about browsers: [Browsers and computers](common:browsers).

:::note
PartCraft runs in the browser, and on the desktop inside CadCraft Studio. Cloud saving is not available yet: you open parts from your computer and save them back to it as files.
:::

## Open PartCraft

1. Open PartCraft.
2. Wait while the screen says "Loading the solid kernel…". This takes a moment the first time.
3. You see an empty 3D view with three base planes, the history on the left ("Part1", then Front plane, Top plane, Right plane) and a box in the view headed "Start a part".
4. The chip near the right end of the status bar says "Mesh kernel": PartCraft builds every part with the mesh kernel in this version, so round faces are flat facets. You can start modeling straight away.

If the view says the browser cannot show 3D, or the kernel did not load, see [Troubleshooting](topic:troubleshooting#the-app-does-not-start).

**Recent files on the start screen** appear as tiles with a small picture of each file as it looked at its last save; the two buttons beside {{ui:Recent files}} switch to a plain list and back. The pictures stay on this computer, are never sent anywhere, and go when you take a file off the list. {{ui:Add a description}} under a tile or row takes one line of your own words (up to 200 characters); it is kept with that file's entry on this computer only, not written into the file. Files are listed in Chrome, Edge and CadCraft Studio; where saving is a download, the picture goes to the file you opened. Press Enter to keep a description, or Escape to leave it as it was. The start screen shows the six newest files and remembers for each app whether you chose tiles or the list. A file not saved since the pictures arrived shows a plain icon until its next save. In the lab build, {{ui:Sort}} beside the two view buttons puts the files shown in another order: {{ui:Last used}}, {{ui:Name (A to Z)}}, {{ui:Name (Z to A)}} or {{ui:Oldest first}} (numbers in names count as numbers). It changes the order only, never which files are shown; the choice is kept for this app on this computer, and {{ui:Save list}} keeps its own order (every file, newest first). A phone's short start card does not show it. In the lab build, {{ui:Find}} in the same heading narrows the list as you type: a file stays when every word you type is in its name, its folder or its description (capitals and accents do not matter), and the matching letters of the name are marked. It searches all the files of this app that the recent list keeps (up to the twenty), including those past the number shown, in the order {{ui:Sort}} chooses, and a line says how many match. {{key:Esc}} or the × button empties the box, and it starts empty after a reload. It does not look inside files, in the Documents panel or in your account. A phone's short start card does not show it. In the lab build, {{ui:Save list}} under the list saves recent-files.csv, a spreadsheet file with one line for each file of this app in the recent list: name, folder, size in bytes, last changed, last opened, last saved here and your description. It includes the files past those shown, up to the twenty the app keeps, so it is a list of recent files and not of every file in a folder. In a browser the file is downloaded and the folder column is empty; CadCraft Studio asks where to save it. A file saved as a download has no size. Text that a spreadsheet would run as a formula is kept as text, with an apostrophe in front. A phone's short start card does not show the button. Above it, **Open now** names the files open in this window (when there are two or more; a click goes to that one), and **Last session** brings back the files that were open when the app was last closed, with **Reopen all** and a button for each; the browser may ask to allow each file again, a file that is gone says so, and the list is offered once. **Clear the list** empties it too.

**Duplicate a file** (lab build). Each recent file has a {{ui:Duplicate}} button beside the remove button; with the keyboard focus on the file, Ctrl+D (Cmd+D on a Mac) does the same. The copy is byte for byte the same file, named "name copy" (then "name copy 2"), keeps your description, goes to the top of the list and is not opened. In CadCraft Studio and the desktop apps it is written straight into the original's folder. In a browser the save window opens in that folder with the name filled in, because a page may not write beside a file without it; the browser may first ask to read the file, and Cancel leaves everything as it was. A downloaded file has no folder, so its button is greyed and says why: open it and use {{ui:Save as}}. A file you saved as a download is listed only in a place left over beside files that can be reopened.

**Rename, delete and the file's menu** (lab build). Right-click a recent file (on a touch screen press and hold it; with the keyboard press the menu key or Shift+F10) for **Open**, **Duplicate**, **Rename…**, **Delete…** and **Remove from this list**. **Rename…** (or F2 on the file) turns the name into a text box: Enter renames the file itself, Esc leaves it. The ending stays as it is, and a file of the same name is never replaced. Where the browser cannot rename a file where it is, **Save under the new name** opens the save window, writes the file there and then removes the old one. **Delete…** (or the Delete key on the file) asks first, then removes the file from the computer, not only the entry, and it cannot be undone. **Remove from this list** leaves the file where it is. A file that is open in this window has to be closed first. An action that cannot work is greyed and says why: a downloaded file, for one, is out of the app's reach.

## Your first part: a plate with a hole

You will make a 60 × 40 mm plate, 10 mm thick, with a 6 mm hole through it. Units are millimeters.

### Sketch the outline

1. Click **Front plane** in the history on the left. The plane highlights in the view.
2. Choose {{ui:Sketch}} in the toolbar, or press {{key:S}}. The view turns to look straight at the plane, and the Line tool is active.
3. Press {{key:R}} for the Rectangle tool.
4. Move the pointer onto the origin (the small red circle with a cross). A small square shows that it snaps. Click.
5. Move up and to the right and click again. You have a rectangle. Its lines are blue: blue means they can still move.

### Give it sizes

1. Press {{key:D}} for the Dimension tool.
2. Click the top line, then click a little above it. A number box opens with the current length.
3. Type `60` and press {{key:Enter}}. The rectangle changes to 60 mm wide.
4. Click the left line, then click a little to the left of it. Type `40` and press {{key:Enter}}.

The chip at the top left of the view now says **Fully defined** and the lines turn to ink (black on the Paper theme, light on the Model theme). Every point and size is fixed.

:::tip
If you started the rectangle away from the origin, the chip still says "Under defined · 2 degrees of freedom". Press {{key:S}} for Select, click one corner, {{key:Shift}}+click the origin, then choose {{ui:• Coincident}} in the right panel.
:::

### Extrude it

1. Choose {{ui:Exit}} in the toolbar, or press {{key:Esc}} until the sketch closes (usually twice).
2. Choose {{ui:Extrude}}. A 10 mm solid appears. "Extrude1" is added to the history, with "Sketch1" indented under it.
3. The right panel shows the extrude's settings. To change the thickness, type a new number in **Depth (mm)** and press {{key:Enter}} or {{key:Tab}}. The part rebuilds at once.

### Add the hole

1. Click the large flat face at the front of the plate (the end of the extrusion). The whole face highlights and the right panel says **Face**.
2. Choose {{ui:Sketch on this face}} in the right panel.
3. Press {{key:P}} for the Point tool and click near the middle of the face.
4. Choose {{ui:Exit}}.
5. Choose {{ui:Hole}}. A 6 mm hole goes through the plate. Change **Diameter (mm)** in the right panel if you like.

The **Part** box at the bottom left now reads a volume, a surface area, the size (60 × 40 × 10 mm) and "Through holes: 1".

### Save it

1. Press {{key:Mod+S}} or choose {{ui:Save}}.
2. Your browser downloads `Part1.partcraft.json` to its downloads folder. The file holds the whole history: open it again with {{ui:Open}} to keep editing.

To rename the part first, click empty space in the view so nothing is selected and type a new **Name** in the right panel.

## Lessons

Press {{ui:Lessons}} in the app bar for short guided lessons. Each step ticks itself off when your part shows it was done, however you did it. The same panel has a {{ui:Tool guide}} tab with a short moving picture of every sketch tool (in the lab): see [See a tool before you use it](topic:sketch-tools#see-a-tool-before-you-use-it).

- **Your first part**: sketch a shape, make a solid, cut a hole.
- **Add a hole**: pick a face, drill it with {{ui:Hole here}} or {{ui:Hole}}, send it through and give it your own size.
- **Round the edges**: round one edge with {{ui:Fillet}}, set the radius, then bevel another with {{ui:Chamfer}}.
- **Get ready to print**: run the check for 3D printing, read it and save an STL or 3MF file.

Press {{ui:Start}} on a lesson. Tick {{ui:Mentor mode}} to get a {{ui:Give me a hint}} button that names the tool to use and makes its button pulse for three seconds (a step done by clicking in the view has no button). A finished lesson earns a badge. Your progress stays in this browser. The panel lies over the right side of the window: close it with × to reach what is under it, and the lesson goes on.

In the lab build, {{ui:Show me}} on the running step draws a pointer from the panel to what to press next, switching to the Design workspace or the ribbon tab that holds it when needed. For a step done in the view it points at a flat face or an edge on screen, or says what to click. It only points: it presses nothing and leaves your part as it is. Any click or key removes it. When the Lessons panel would cover the spot, the panel moves to the other side. When a floating card lies over the button, Show me says so: close the card and press it again. If your system asks for reduced motion, the pointer appears on the target without gliding.

In the lab build, {{ui:Tour of the screen}} shows you where things are on the screen you have. Open it from {{ui:Help}} or from the quiet link on the start card; it never opens by itself. A card and a pointer go to each area in turn: the tools, the 3D view, the feature tree, Properties, command search and Help, saying what each is for. A stop that your layout does not show is skipped, so it follows the layout you chose. {{ui:Next}} and {{ui:Back}} step through it, and so do the right and left arrow keys; {{ui:Close}} or Esc ends it. The card stays clear of what it points at and fits a narrow window. It presses nothing and changes no file, setting or Undo step. If your system asks for reduced motion, the pointer appears without gliding.

In the lab build, a first start offers a short card: {{ui:Show me around}} opens it, and its second step, {{ui:Choose your layout}}, draws up to four screen layouts with the one in use selected. Pick one and the app changes at once; going on without a pick keeps what you have. The last step offers the {{ui:Tour of the screen}} for the layout you chose. The first thing you draw closes the card, and on a phone the layout step is left out.

## Where to go next

- [Draw your first sketch](topic:sketch-basics) and [Fully define a sketch](topic:relations-dimensions) explain the sketcher properly.
- [Change a part through its history](topic:edit-history) shows how to edit what you built.
- [Round, bevel and hollow](topic:fillet-chamfer-shell) and [Make a drawing](topic:drawing-pdf) finish the part. [What is not built yet](topic:not-built-yet) lists what this version does not do, such as sweeps and lofts.
- [Coming from another parametric modeler](topic:coming-from) lists the habits that work differently here.
- [Keys and mouse](topic:keyboard) is the full list of shortcuts.
- [Using this help](common:help).
