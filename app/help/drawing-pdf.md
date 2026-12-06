---
title: Make a drawing with views, a section and GD&T
summary: Open the drawing sheet, add sections, details, auxiliary, broken and flat pattern views, move them, use more sheets, place GD&T symbols, fill in the title block and the revisions, and export the drawing as a PDF.
section: tasks
order: 140
keywords: aligned section, broken-out section, auxiliary view, break view, broken view, flat pattern view, first angle, third angle, portrait, landscape, sheets, multiple sheets, move view, align views, back view, copy view, hole table, hole chart, hole positions, tags, drawing, 2d drawing, sheet, sheet size, a4, a3, a2, a1, a0, ansi, title block, revision, revision block, drawing number, material, pdf, views, orthographic, third angle, isometric, section view, detail view, gd&t, datum, feature control frame, tolerance, position, flatness, surface finish, roughness, title block, print
---

PartCraft makes a drawing from the part: front, top and right views, an isometric view, overall sizes and a title block on a sheet from A4 to A0 or ANSI A to E. On top of that you can add as many sections and details as you need, auxiliary, broken and standard views, more sheets, and GD&T symbols. The drawing updates when the part changes, and its views, sheets and settings are saved in the part file.

## Open the drawing sheet

1. Build the part. (With nothing built: "Build a solid first, then make its drawing.")
2. Choose {{ui:Drawing}} in the toolbar.

The 3D view is replaced by the sheet. The toolbar shows {{ui:Datum}}, {{ui:Frame}}, {{ui:Finish}}, {{ui:Detail}}, {{ui:PDF}}, {{ui:Back}} and the {{ui:Add view}} menu, and the right panel is headed **Drawing**. The status bar says how the views were made: "Drawing (curves are drawn as facets). Datum, Frame and Finish place GD&T on a view; the panel sets a section and a detail view." The views are drawn from the mesh kernel's facets, so round edges are short straight pieces; true arcs need an exact kernel, which this version does not have.

Move round the sheet: roll the wheel to zoom, drag with the right or middle button to pan, press {{key:F}} to fit the sheet. With the sheet focused, {{key:Plus}} and {{key:Minus}} zoom and {{key:Shift}} with the arrow keys pans.

Choose {{ui:Back}}, {{ui:Back to the model}} or press {{key:Esc}} (with nothing selected and no tool active) to return to the 3D model.

## What is on the sheet

- **The sheet you choose** (A3 landscape unless you pick another), with a border and a **title block**: title, company, drawing number, revision, material, drawn / checked / approved by, date, scale, sheet size, "Units: millimeters" with the projection (third angle or first angle), the sheet number when there is more than one, and whether the views are exact or faceted.
- A **revision block** in the top-right corner once you add a revision.
- **Front, top and right views**: in third angle the top view is above the front view and the right view to its right; in first angle they are below and to the left. Hidden edges dashed.
- An **isometric view** where there is room.
- **Overall sizes**: width and height on the front view, depth on the top view.
- Your **dimensions**, hole callouts and center lines, from the {{ui:Dimension}} menu: see [Dimension a drawing, and keep it with the part](topic:drawing-dimensions), which also covers what happens when the part changes.
- One **scale** for the main views from the ISO series (1:1, 1:2, 1:5 … 2:1, 5:1, 10:1), picked so they fit.

## Choose the sheet size

On the drawing sheet, with nothing selected, pick {{ui:Sheet}} in the right panel: **A4, A3, A2, A1, A0** (ISO 216) or **ANSI A, B, C, D, E** (11 × 8.5 to 44 × 34 in). The views are laid out again at the largest ISO scale that fits, so a bigger sheet can show the part bigger.

## Fill in the title block

The right panel's **Title block** fields go straight onto the sheet: {{ui:Title}}, {{ui:Drawing no.}}, {{ui:Revision}}, {{ui:Company}}, {{ui:Drawn by}}, {{ui:Checked by}}, {{ui:Approved by}}, {{ui:Date}} (year-month-day), {{ui:General tolerance}} and {{ui:Finish}} (the last two print just above the title block). Type in a box and press {{key:Enter}} or click away. An empty box leaves its cell blank, except:

- **Title** shows the part's name until you type one.
- **Date** shows today until you type one.
- **Revision** shows the newest revision in the list until you type one.

**Material** comes from the part: click empty space in the model, then pick {{ui:Material}} in the Part panel. The same material gives Measure's mass properties their density.

## Add revisions

Under **Revisions**, click {{ui:Add revision}}. Each new row takes the next letter (A, B, C …, after Z comes AA) and today's date. Type what changed and who made the change. {{ui:Delete}} removes a row. The revision block in the top-right corner of the sheet lists them, oldest first, up to 20.

Sheet size, title block, revisions and material are saved in the part file, and each change is one step of {{ui:Undo}}.

## Add a section view

The part is cut by a plane and the cut is hatched. Like the other views, a section is drawn from facets, so round edges are short straight pieces.

**The first section, from the panel:**

1. In the right panel, set **Section A-A** to **Of the front view**, **Of the top view** or **Of the right view**.
2. The section appears on the sheet, hatched where the cut passes through material, with the cutting line and its "A" arrows on the view it is taken from.
3. Set **Cut at (mm)** to move the cutting plane. It starts through the middle of the part.

Set **Section A-A** back to **None** to remove it (views taken from it go too).

**As many more as you need, by drawing the cutting line:**

1. Choose {{ui:Add view}}, then {{ui:Section view}}.
2. Click two points on a view. A line within a few degrees of level or upright is made exactly level or upright.
3. The new section (C-C, D-D …) is placed in line with the view it was cut from when there is room, else in free space.

Click the new view to set where it cuts (**Cut at height (mm)** or **Cut at across (mm)**, measured like the part's own coordinates in that view) or to tick **Look the other way**. A section can be cut from the front, top, right or any standard, section or auxiliary view.

## Add an aligned section

An aligned section has a cutting line with one bend, for features that sit at an angle to each other, such as holes round a flange. The second leg is turned flat, so both legs show at their true length.

Choose {{ui:Add view}}, then {{ui:Aligned section}}, and click three points: one end, the bend, the other end. The two legs must bend by less than 90°.

## Add detail views

1. Choose {{ui:Detail}} in the toolbar. For the first one you can also set **Detail B** in the panel to the view to enlarge.
2. Click the center of the area to enlarge, on that view. A circle marks it, and the enlarged view appears with its own letter and scale, for example "Detail B (2:1)".
3. Set **Detail radius (mm)** for the size of the circle and **Detail scale** for the enlargement: 2, 4, 5 or 10 × the sheet. The first detail's settings are in the Drawing panel; for the others, click the view.

Choose {{ui:Detail}} again for each further one. A detail can be taken from any view except the isometric, a flat pattern or another detail.

## Add an auxiliary view

An auxiliary view looks square to a sloped edge, so a sloped face shows its true shape. Choose {{ui:Add view}}, then {{ui:Auxiliary view}}, and click the edge on a view. The new view is placed in line with that view, on the side it is seen from, with an arrow and its letter at the edge. **Look from the other side** in its panel turns it round.

## Open a broken-out section

A broken-out section opens a round window in a view to show what is inside, without a separate view.

1. Choose {{ui:Add view}}, then {{ui:Broken-out section}}, and click the middle of the area on a view.
2. Click the view to set the window's middle, **Detail radius (mm)** and **Cut down to (mm)**: how far toward the viewer the material is kept, measured along the viewing direction. It starts at the middle of the part.

The window is hatched where it cuts material and has a wavy edge. The small x in the panel removes it.

## Shorten a long view with a break

1. Choose {{ui:Add view}}, then {{ui:Break a view}}.
2. Click where the part left out starts, then where it ends, on the same view. Two clicks side by side leave out a width; one above the other, a height.

The view is drawn with a 6 mm gap between two zigzag lines, and the sheet's scale is picked for the shorter view. Dimensions keep the part's true sizes. A break on the front view is carried to the top view (widths) and the right view (heights) while they are lined up with it. Click the view to type the exact start and end, or to remove the break with the small x. A view can have several breaks that do not overlap.

## Add the flat pattern of a sheet metal part

Choose {{ui:Add view}}, then {{ui:Flat pattern view}}. The view shows the flat outline with the bend lines as chain lines, each noted with its direction, angle and radius, and the flat's overall size under it. It is the same flat pattern as in [Sheet metal](topic:sheet-metal), so it needs a sheet metal part; where the flat cannot be made, the drawing says why and draws no flat pattern.

## Add other views

In the Drawing panel, **Add a view** puts a front, back, left, right, top, bottom or isometric view on the sheet shown. Use it to build up further sheets.

## Move, line up and remove views

- **Drag** a view to move it. Click it to select it; the arrow keys then move it 1 mm, and {{key:Delete}} removes it (with the views made from it). {{ui:Undo}} brings it back.
- A **projected view** (top and right from front; a section or auxiliary view from the view it was taken from) only moves along its projection line, and moving its parent takes it along. In the view's panel, **Line up** can break that (**Not lined up**), restore it (**Projected from …**), or set the view **Level with** or **Above or below** another view.
- **View scale** gives a view its own scale, written under it. **Middle across (mm)** and **Middle up (mm)** place it exactly.
- A main view you delete is listed in the panel as removed, with **Show** to bring it back.

## Use more than one sheet

- Choose {{ui:Add sheet}} (in the panel or in the {{ui:Add view}} menu). **Showing** picks the sheet you are working on.
- Each sheet has its own **Sheet** size, **Orientation** (landscape or portrait) and **Sheet scale**.
- Select a view and use **On sheet** to move it, or **Copy to** to put a second copy on a sheet (the same sheet works too). A copy of a section or detail keeps its letter: it is the same view shown again, and you can give it its own scale.
- {{ui:Delete sheet}} removes a sheet; its views go back to sheet 1.

## First-angle projection

Set **Projection** to **First angle** in the panel. The same views are drawn, placed on the other side: the top view below the front view, the right view to its left. Views you had dragged are laid out again. The setting is for the whole drawing and the title block says which it is.

## Add a hole table

A hole table lists the part's holes with their positions, for drilling or CNC: choose **Hole table** › **Of the top view** (or front, or right) in the panel.

- Every hole seen end-on in that view gets a tag beside it: **A1**, **A2** … for the first size, **B1** … for the next.
- The table lists each tag, its **X** and **Y** in millimeters, and its size: "Ø14 THRU", "Ø6.6 × 10 DEEP", a counterbore or countersink, or a tapped hole's thread callout.
- X and Y are measured from the lower-left corner of the view's outline, marked **X0 Y0** on the sheet.
- Holes made by patterns are included. Holes that are not square to the view are counted in the panel and left out of the table.

The table goes in a free area of the sheet and into the PDF.

## Place GD&T and surface finish symbols

1. Choose {{ui:Datum}}, {{ui:Frame}} (a feature control frame) or {{ui:Finish}} (a surface finish symbol).
2. Click the point on a view where it attaches. It snaps to the nearest drawn line within 2.5 mm. A symbol put on a corner, an edge or a round edge holds it and moves with it when the part changes.
3. The symbol appears with a leader, selected, and the right panel shows its settings.

Drag a symbol to move it; its leader stays on the point. With a symbol selected, the arrow keys nudge it 1 mm. {{key:Delete}} or {{key:Backspace}} (or {{ui:Delete}} in the panel) removes it; {{ui:Done}} or {{key:Esc}} deselects it. Every change is in the undo list.

### Datum

**Letter**: A to Z, without I, O and Q (they read as 1, 0 and O). Each new datum takes the next free letter.

### Feature control frame

| Setting | Choices |
|---|---|
| **Tolerance** | Straightness, Flatness, Circularity, Cylindricity, Profile of a line, Profile of a surface, Perpendicularity, Angularity, Parallelism, Position, Concentricity and Symmetry (both removed in Y14.5-2018, and marked so), Circular runout, Total runout |
| **Zone (mm)** | The tolerance value, default 0.1 |
| **Diameter zone (⌀)** | For characteristics with a cylindrical zone; on by default for Position |
| **Material** | RFS (none), MMC (Ⓜ), LMC (Ⓛ), where the characteristic allows it |
| **Primary / Secondary / Tertiary datum** | Up to three datum letters, each with a **… modifier** (MMB, LMB) where allowed |

PartCraft checks the frame against the rules of ASME Y14.5 and says what is wrong at the top of the panel, for example "Flatness is a form tolerance: it takes no datum references." or "Position needs at least one datum reference." The line **Reads** spells out the frame.

### Surface finish

| Setting | Choices | Default |
|---|---|---|
| **Ra (µm)** | Roughness average | 1.6 |
| **Process** | any process, machined, no material removed | machined |
| **Note** | Up to 40 characters, such as a lay or a process | |
| **Roughness figure**, **Lay of the surface pattern**, **Machining allowance** | Ra or Rz; the lay symbol; an allowance in mm | Ra, not given, none |

Symbols copy and paste ({{key:Ctrl+C}}, {{key:Ctrl+V}}). Notes, leader notes, tables, hatching, pictures, welding symbols and free lines are in the {{ui:Annotate}} menu: [Notes, tables, hatching, pictures and symbols](topic:drawing-notes). Revision tags and Issue revision: [Assembly drawings and revisions](topic:assembly-drawing).

With nothing selected, the panel lists **Notes on the sheet**, each with **Select**.

## Export the PDF

Choose {{ui:PDF}} in the toolbar, {{ui:Export PDF}} in the panel, or {{ui:Export}}, then {{ui:Drawing (PDF): views, section, detail, GD&T}} from the model. The PDF downloads as `<part name> - drawing.pdf` with one page for each sheet, each at its own size, and the status bar lists what is on it.

Print it at "Actual size" on paper of the sheet's size to keep the scale true.

## Limits

| Not built yet | Do this today |
|---|---|
| Ordinate and arc-length dimensions placed by clicking, and built-in fit tables | See the limits in [Dimension a drawing](topic:drawing-dimensions) |
| A pictorial view in perspective; a cutting line with more than one bend or with steps (offset section); a broken-out area of any shape other than a circle | Use two sections or two broken-out windows |
| True arcs in views with the mesh kernel | Views are drawn from the facets |
| Italic or other fonts in sheet notes, solid fills, and DWG or DXF export of the sheet's notes and tables | Export the PDF |

Characters outside the Western European set print as "?" (the PDF uses the reader's built-in Helvetica). The GD&T symbols are drawn as lines, so they print in any reader. A part file with added views or sheets is meant for this version or later: an older PartCraft does not show them.

## Let the sheet do it

- **Sheet › Automatic** picks the paper for you: the largest standard scale up to 1:1, on the smallest A-size sheet that holds the views at that scale (the list shows which one it took).
- **Dimension the holes** dimensions the holes on the view that sees most of them end-on: a center mark on each, one callout per size ("2× Ø6 THRU" with a leader), and their positions measured from the view's lower-left corner. The overall width, height and depth are there unless you untick {{ui:Overall dimensions drawn by the sheet}}.

