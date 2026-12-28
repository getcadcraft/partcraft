---
title: Make a drawing with views, a section and GD&T
summary: Open the drawing sheet, add sections, details, auxiliary, broken and flat pattern views, move them, use more sheets, place GD&T symbols, fill in the title block and the revisions, mark the drawing with a status and stamp, and export it as a PDF, SVG, DXF or DWG file, or the sheets you pick as PNG pictures.
section: tasks
order: 140
keywords: margins, border margins, sheet margins, move the border, frame inset, title block editor, edit title block, edit border, move text, align text, label height, border fields, shaded, shaded view, shaded drawing view, shown as, view without lines, filled view, rename view, view name, snap to grid, drawing grid, duplicate sheet, copy sheet, box select, select several, saved view on a drawing, turned view, rotate drawing view, view from 3d view, any orientation, custom view, projected view, not true length, export drawing as svg, export drawing as dxf, export drawing as dwg, drawing sheet dxf, drawing sheet dwg, save sheet, all sheets zip, removed section, revolved section, cross section, cross-section, rib section, aligned section, stepped section, offset section, broken-out section, broken-out rectangle, broken-out outline, view on a face, true shape of a sloped face, auxiliary view, break view, broken view, flat pattern view, first angle, third angle, portrait, landscape, sheets, multiple sheets, move view, align views, back view, copy view, hole table, hole chart, hole positions, tags, drawing, 2d drawing, sheet, sheet size, a4, a3, a2, a1, a0, ansi, title block, revision, revision block, drawing number, material, pdf, views, orthographic, third angle, isometric, section view, detail view, rectangle detail, outline detail, detail region, detail border, gd&t, datum, feature control frame, tolerance, position, flatness, surface finish, roughness, title block, print, status, stamp, watermark, in work, for review, released, obsolete, draft stamp, tangent edges, tangent lines, fillet lines, smooth edges, rounded edges, phantom line, long sheet, elongated sheet, a4x3, a3x3, custom sheet size, own sheet size, edge symbol, edge break, burr, deburr, chamfer edges, broken edges, state of edges, iso 13715, export chosen sheets, export png, drawing as a picture, dpi, drawing template, save drawing as template, company border, own title block, title block from svg, title block from dwg, title block from dxf, import drawing template, border from dwg, border from dxf, pctemplate, view label height, view name size, section letter size, detail letter size, bigger view names, print drawing, Ctrl+P, custom scale, typed scale, own scale, edit lines, hide a line, hide one line, color a line, color single lines, hide edge in a view, remove a line from a view, lost line choice, current view as dxf, 3d view to dxf
---

PartCraft makes a drawing from the part: front, top and right views, an isometric view, overall sizes and a title block on a sheet from A4 to A0 or ANSI A to E. On top of that you can add as many sections and details as you need, auxiliary, broken and standard views, more sheets, and GD&T symbols. The drawing updates when the part changes, and its views, sheets and settings are saved in the part file.

To have the views and dimensions placed for you, use {{ui:One-step drawing}}: see [Drawing in one step](topic:drawing-dimensions).

## Open the drawing sheet

1. Build the part. (With nothing built: "Build a solid first, then make its drawing.")
2. Choose {{ui:Drawing}} in the toolbar.

The 3D view is replaced by the sheet. The toolbar shows {{ui:Datum}}, {{ui:Frame}}, {{ui:Finish}}, {{ui:Detail}}, {{ui:PDF}}, {{ui:SVG}}, {{ui:DXF}}, {{ui:DWG}}, {{ui:Back}} and the {{ui:Add view}} menu, and the right panel is headed **Drawing**. The status bar says how the views were made: "Drawing (curves are drawn as facets). Datum, Frame and Finish place GD&T on a view; the panel sets a section and a detail view." The views are drawn from the mesh kernel's facets, so round edges are short straight pieces; true arcs need an exact kernel, which this version does not have.

Move round the sheet: roll the wheel to zoom, drag with the right or middle button to pan, press {{key:F}} to fit the sheet. With the sheet focused, {{key:Plus}} and {{key:Minus}} zoom and {{key:Shift}} with the arrow keys pans.

Choose {{ui:Back}}, {{ui:Back to the model}} or press {{key:Esc}} (with nothing selected and no tool active) to return to the 3D model.

## Check whether an exported drawing is still current

Every drawing PartCraft saves as PDF, SVG, DXF or DWG carries a small stamp inside the file: the name of the part, the revision, the date, the sheet, and a fingerprint of the part and of the sheet as they were when the file was written. The stamp does not show on the paper and does not change how the file opens in other programs (in a DXF or DWG it is a few lines of text on a layer named PC-DATA that does not plot, below the sheet).

To check a file, choose {{ui:Check an export}} in the {{ui:Drawing}} group, then choose the file or drop it into the dialog. The answer is one of:

- **Current**: the part and the sheet are as they were when the file was written.
- **The part has changed since**: the views that would look different now are named, and so are views added or removed since.
- **The sheet has changed since**: the part is as exported, but the dimensions or notes of a sheet are not the same.
- **From another part**: the file was made from a part with another name.
- **No stamp**: the file was saved by an older version or another program.

If the file was made with the other solid kernel (mesh or exact), the lines cannot be compared one by one and the dialog says so.

{{ui:Print the stamp as a small line on the sheet}} (in the drawing's panel, next to {{ui:Export PDF}}) also prints the same facts as one small line along the bottom edge of every exported sheet. That line is on the paper; the stamp inside the file is always written. Assembly drawings carry no stamp yet.

The stamp shows what a file was made from, not that nobody changed it afterwards: it is not a signature. A file that went through another program and was saved again may lose it.

## Keep lines thin and notes readable on screen

Zoom in on a crowded view and the lines grow with it, so a thick outline hides the detail beside it. Three switches in the {{ui:Views}} menu change how the sheet is drawn on the screen only:

- {{ui:Thin lines}}: every line is one hair wide however far you zoom in, and the marks at points keep one small size, so close edges and small features can be told apart.
- {{ui:Hold line widths}}: every line stays as wide on screen as it is on paper at 100 %, however far you zoom in or out, so thick outlines and thin hidden lines stay told apart and close edges stay apart. Dashes keep their lengths on the sheet. Switching it on switches {{ui:Thin lines}} off, and the other way round.
- {{ui:Readable annotations}}: text and dimension arrows are never drawn smaller than a readable size on screen, for working zoomed far out. Where several notes then land on each other, zoom in a step.

None of them changes the drawing. The sheet prints and exports (PDF, SVG, DXF, DWG) at its real line widths and sizes, and the switches are not saved in the file: PartCraft remembers them for you in this browser.

## What is on the sheet

- **The sheet you choose** (A3 landscape unless you pick another), with a border and a **title block**: title, company, drawing number, revision, material, drawn / checked / approved by, date, scale, sheet size, "Units: millimeters" (or the unit you chose for the drawing: see [Dimension a drawing](topic:drawing-dimensions)) with the projection (third angle or first angle), the sheet number when there is more than one, and whether the views are exact or faceted.
- A **revision block** in the top-right corner once you add a revision.
- **Front, top and right views**: in third angle the top view is above the front view and the right view to its right; in first angle they are below and to the left. Hidden edges dashed.
- An **isometric view** where there is room.
- **Overall sizes**: width and height on the front view, depth on the top view.
- Your **dimensions**, hole callouts and center lines, from the {{ui:Dimension}} menu: see [Dimension a drawing, and keep it with the part](topic:drawing-dimensions), which also covers what happens when the part changes.
- One **scale** for the main views from the ISO series (1:1, 1:2, 1:5 … 2:1, 5:1, 10:1), picked so they fit.

## Tangent edges

A tangent edge is the line where a rounded surface runs smoothly into the face beside it, for example where a fillet meets a flat face. It is not a sharp edge, so a drawing leaves it out unless you ask: a rounded part can then look like a plain block, most of all in the isometric view. This is in the lab.

**For the whole drawing:** with nothing selected, set {{ui:Tangent edges}} in the right panel:

| Choice | What is drawn |
|---|---|
| {{ui:Not drawn}} | No tangent edges. This is how a drawing starts |
| {{ui:Thin}} | A thin line with one long dash and two short ones |
| {{ui:Like other edges}} | A solid line, as thick as the visible edges |

**For one view:** click the view and set its {{ui:Tangent edges}}. It starts at {{ui:As the sheet}}, which follows the drawing's setting; the other three choices hold for that view alone.

**Try it:** make a block 100 × 50 × 20 mm, round its two long top edges with a 5 mm fillet and open the drawing. Set {{ui:Tangent edges}} to {{ui:Thin}}: the front view gets one line, the top view two, the isometric view three (the fourth is behind the part) and the right view none, because it looks along the rounds. Then click the front view and set it to {{ui:Not drawn}}: only that view loses its line.

- Only tangent edges that can be seen are drawn. Hidden ones are never drawn, also in views that show hidden edges dashed.
- A line seen end-on, or lying on the outline of the view, shows nothing extra.
- Drawing them adds nothing for a dimension or a symbol to snap to. A dimension takes hold of the part's own edges and corners, as before.
- Where the part has none, a view's panel says "This part has no tangent edges to draw.", and so does the drawing's panel once {{ui:Thin}} or {{ui:Like other edges}} is chosen. That is so for a part with no rounds and for an imported triangle mesh, which does not say which of its triangles make a rounded surface.
- A broken-out section keeps the tangent edges that the cut leaves: a line runs up to the window and stops where the cut removes the round. Inside the window only what can be seen after the cut is drawn, so a round the floor covers shows nothing there. This holds for a part drawing; a window cut out of an assembly drawing, or one on a section view, still draws none inside.
- An assembly drawing has {{ui:Tangent edges}} too, for the sheet and for each view, with the same three choices. The rounded edges of each placed part are drawn, never one that another part hides. A drawing that does not ask for them is made as before, and nothing is worked out for it. This is in the lab.
- The choices are saved in the part file and are one step of {{ui:Undo}} each. They are in the PDF and in the SVG. In a DXF or DWG of a sheet (and in the DWG of the [variant pack](topic:variant-pack)), thin tangent edges are on the layer PC-VISIBLE with the linetype PC_PHANTOM.

## Hidden lines

The dashed lines of edges hidden behind other parts can be left out. They are drawn by default.

- **For the whole drawing:** with nothing selected, {{ui:Drawing settings}} has {{ui:Hidden lines}}: {{ui:Shown}} or {{ui:Left out}}.
- **For one view:** select the view; {{ui:Hidden lines}} sits beside {{ui:Tangent edges}} with {{ui:As the sheet}}, {{ui:Shown}} and {{ui:Left out}}. A view's own choice wins over the drawing's, so one view can lose its dashed edges while the others keep theirs. Section and detail views take the setting too; a view that has no hidden edges by its kind does not change.
- The PDF, SVG, DXF and DWG of the sheet follow what the screen shows. The choice is saved in the part file and is one step of {{ui:Undo}} each. A drawing saved before this setting opens and looks as it did.

## Lines body by body

In a part of two or more bodies (made with the Exact Solids add-on), each view can say for itself what every body shows. This is in the lab. Select the view and open {{ui:Per body}} under {{ui:Hidden lines}} and {{ui:Tangent edges}}. Each body has its own two choices:

- {{ui:Hidden lines}}: {{ui:As the view}}, {{ui:Show}} or {{ui:Leave out}}.
- {{ui:Tangent edges}}: {{ui:As the view}}, {{ui:Show}}, {{ui:Thin}} or {{ui:Leave out}}.

The PDF, SVG and DXF of the sheet follow. A body left out still hides the lines of the others behind it. {{ui:Reset}} puts every body back to {{ui:As the view}}. A body you delete later drops out of the list. An assembly drawing has the same fold as {{ui:Per part}}, one entry for each placed copy (a copy inside a sub-assembly is named after it), with both choices, and its views have the {{ui:Hidden lines}} row too. A copy set to {{ui:Show}} in a view whose hidden lines are off has its own dashed lines drawn; the other parts still hide it, and it still hides them.

**Try it:** draw a box with a hole and make a pin in the hole as a second body. In the drawing's front view set the pin's {{ui:Hidden lines}} to {{ui:Leave out}}: the pin's dashed lines go and the box keeps its own.

### Hide a body in one view

This is in the lab. Each row of {{ui:Per body}} starts with an eye. Close it and that body is left out of this view only: its lines, its hidden and tangent edges, its section hatching and its shading go, and the other views stay as they are. The PDF, SVG, DXF and DWG follow. Open the eye and it is back. The view's row in the list of views says how many it leaves out, such as "2 hidden", and {{ui:Show all}} above the list opens every eye.

- A view needs one body, so the last open eye cannot be closed.
- A dimension, center mark, symbol, leader or balloon attached to a hidden body is not drawn, on screen or in a file. The view's panel lists it under "Not shown: body hidden". It is not lost: it comes back unchanged when you open the eye. An ordinate series that holds to a hidden body is left out whole. The hole table still lists the part's holes.
- A view made from another one (projected, section, detail or auxiliary) starts with the same eyes closed. After that it has its own: opening one does not change the view it came from, and it does not follow later changes there.
- A view that uses a saved view also leaves out what the saved view hides; those eyes are shut and cannot be opened here.
- With the standard kernel a part is one body, so the list has one row and its eye cannot close. Parts of several bodies need the Exact Solids add-on, or use an assembly drawing, where the rows are its parts.

**Try it:** make a plate with a block and a pin on it, each as a new body. In the front view of its drawing close the block's eye: the block goes from the front view and stays in the top view.

## Save one view alone

With a view selected, the {{ui:Save this view}} buttons in the drawing's right panel write that one view as **SVG, DXF or DWG** at the part's true size, whatever the sheet's scale is: the 80 mm length of a part measures 80 when the file is opened in CadCraft. The file has no border, title block, notes, tables or dimensions, only the view's lines, on the same layers as the sheet's DXF. The file's lower left corner is 0, 0 and an SVG's width and height in millimeters are the view's size. The name is the part's name, a dash and the view's name, such as `Block - Front.dxf`.

- Dashes keep their length from 20 to 400 mm of view size; a smaller or larger view takes them ten times shorter or longer for each factor of ten outside that range, so they never turn into a solid line. The thin pen of tangent edges is kept.
- A view with break lines is not at true size along the break, so it cannot be saved this way: remove the break first.
- With no single view selected the buttons are off.
- An assistant does the same with `drawing_export` and a `view` (see [the assistant tools](topic:use-with-ai-assistants)), and the command line with `partcraft drawing` (see [scripts and the command line](topic:scripts-and-cli)).

## Hide or color single lines

In the lab. Click a view and press {{ui:Edit lines}} in the right panel. Lines light up under the pointer, curves and tangent edges too.

- Click a line to pick it, or drag a box over several. {{ui:Shift}} adds to what is picked. A curve is one line: all its pieces go together, also the pieces split into seen and hidden.
- Press {{ui:Hide}}, or a color. {{ui:Clear}} takes the choice of the picked lines back, {{ui:Show all}} every choice of the view. Each is one Undo step. {{ui:Delete}} hides, {{ui:Esc}} finishes.
- Where lines lie on each other (the front and the back edge of a block in a front view), the panel lists them under {{ui:Lines lying here}}. They are drawn as one line, so hiding either takes it off.
- Hidden lines are faint while the tool is on, so they can be picked again. Hiding a line does not show what lies behind it: the view's hidden lines were worked out with that line in front.
- Choices are in the sheet, the PDF, SVG, PNG, DXF and DWG, and in a view saved alone. A colored line keeps its width and dashes; in DXF and DWG it has the nearest numbered color. {{ui:Print in black}} keeps hidden lines hidden and draws colored ones black.
- A detail view also takes the choices of the view it was taken from, and can have its own. A copied view takes its choices along.
- A view holds at most 500 choices.

**After the model changes.** A line along a named edge is held by the two faces that meet there, so it follows a changed dimension. When that edge is gone (its feature deleted), the panel lists the choice as lost; {{ui:Clear lost}} removes it. The outline of a round face, a free curve, a flat pattern view and every line of an assembly drawing have no such edge: their choices are held by the line's place in the view. They stay when the view is moved or scaled, and are lost after a change to that line or when the view is turned.

A part or assembly with such choices needs this version or later.

**Try it:** make a block 80 × 40 × 20 mm with a hole, open the drawing, click the front view, {{ui:Edit lines}}, click the bottom line and press red. Make the block deeper: the line is still red.

## Shaded views

A view can be filled in, like the part in the 3D view, instead of being lines only. This is in the lab. Click a view and set {{ui:Shown as}} in the right panel, next to {{ui:Tangent edges}}:

| Choice | What the view shows |
|---|---|
| {{ui:Lines}} | Lines only. This is how every view starts |
| {{ui:Shaded with lines}} | The part filled in its color, with faces toward the upper left lighter and faces away from it darker, and the view's lines over it |
| {{ui:Shaded}} | The filled picture alone: the view's visible and hidden lines are not drawn. Its center lines, dimensions, notes and name stay |

**Which views:** the front, top, right and isometric views, and the standard, free and projected views you add. A section, detail, auxiliary, broken-out or flat pattern view has no {{ui:Shown as}}. A view with breaks shows lines only.

**Try it:** open a drawing of a part with one colored face, click the isometric view and choose {{ui:Shaded with lines}}: the picture lies under the lines and the colored face keeps its color. Choose {{ui:Shaded}}: the lines of that view go and the picture stays. The other views do not change. Add a hole and open the drawing again: the picture shows it. Change the view's scale or drag the view: the picture goes with it.

- **PDF, SVG and PNG** hold the picture under the lines. The picture is a JPEG at up to 200 dots per inch of paper, never more than 2400 pixels on its longer side, so a very large view is a little soft.
- **DXF and DWG** are written without pictures. The status bar says how many shaded pictures were left out. For a view set to {{ui:Shaded}} the lines are written anyway, so the file is not empty there.
- The picture has a white background. A view placed over another view covers it with white where it has no part, as a picture put on the sheet would.
- The picture is made again by itself when the part, the view's direction, the scale or the part's colors change, and the first time a drawing is opened. It is kept in memory only: it is not in the part file, which holds just the choice. Moving a view does not make it again.
- Dimensions still take hold of the part's own edges and corners in a shaded view.
- The choice is one step of {{ui:Undo}} and is saved in the part file. An older PartCraft refuses a file with a shaded view instead of showing it as lines.

Not built yet: shading in assembly drawings (the views there are lines only), a color for each part of an assembly, shadows, a light you can move, a view with breaks, and shaded views in the exports of other pages (the variant pack and the package files show lines).

## Drawing settings

With nothing selected, the Drawing panel has **Drawing settings** for the whole drawing: the **Standard**, how its figures are written, the **Line group**, the **Font** and the **Language**. Two more choices for the whole drawing are in the same panel: a [dimension text height](topic:drawing-dimensions#text-height) and [a color for each kind of model line](topic:drawing-notes#color-for-model-lines). {{ui:View label height (mm)}}, beside the dimension text height, sets how tall the view names and the section, detail and view letters are, from 2.5 to 10 mm (empty: 3.5; a number outside that range is not taken). A taller name stands lower under its view. Dimensions, notes, tables and the title block do not change, the SCALE line under an ASME detail's name keeps its own size, and assembly drawings keep 3.5 mm. In a DXF or DWG the text height of a name, as of any text, is that of its capital letters (5.03 for 7).

- **Standard**: ISO or ASME. Picking one fills the settings in this table, and also sets {{ui:Projection}}; each can then be changed by itself.

| Setting | ISO sets | ASME sets |
|---|---|---|
| Projection | First angle | Third angle |
| Dimension text | Along the line, above it | Level, read from the bottom of the sheet, in a break of the line |
| Decimal mark | By the language of the drawing (point or comma) | Point |
| View names | Section A-A, Detail B (2:1) | SECTION A-A, DETAIL B with SCALE 2:1 beneath |
| Keep zeros after the decimal mark | On | On |

A new drawing shows ISO with third angle and a point until you pick a standard. Picking ISO after ASME sets first angle: choose Third in Projection if you want it back. Changing the projection places the views again.

- **Dimension text, level in a break**: horizontal, vertical and angled dimensions, angle dimensions and the overall dimensions. A radius, diameter or hole note stands beside the end of a short shoulder. When a line is too short for the figure and both arrows, the arrows come in from outside; drag the figure out if it still crowds. Hole position numbers and ordinate numbers keep running along their witness lines.
- **Keep zeros after the decimal mark**: on, a figure has the number of places its precision sets (a dimension's {{ui:Decimals}} set to 2 reads 1.50; inches with none set read 1.500; millimeters with none set drop the zeros, as before). Off, zeros at the end are cut (1.5), tolerances too.
- **Line group**: a pair of thick and thin pens, 0.25 / 0.13, 0.35 / 0.18, 0.5 / 0.25 or 0.7 / 0.35 mm. Outlines use the thick pen; hidden, center, dimension, extension, hatch, tangent and leader lines use the thin one. "As before" keeps the pens the drawing had. The pens are the same on the sheet and in the PDF, SVG, DXF and DWG files.

- **Font**: Sans (Helvetica), Serif (Times) or Monospace (Courier) for every word on the sheet. Text widths are measured with the pick, so the title block and the tables still fit. The PDF uses the reader's built-in face of that name; the SVG names the family; the DXF and DWG text style names the matching font.
- **Language of the drawing**: "As the app", or one of the Latin-script languages the PDF can write. It sets the words the drawing writes itself (view names, SCALE, title block and table headings, status words); they come from the app's own language files, and a word a language file lacks stays as the app says it. Text you typed is never translated.
- **ASME and inches**: with the ASME standard, an inch figure below one is written without the zero before the mark (.500), and a millimeter figure keeps it.
- **Use as my default** keeps the standard, projection, dimension text, decimal mark, zeros, view names, line group, font and language in this browser; a drawing opened for the first time starts with them. A drawing that already exists is not changed.

The choices are saved in the part file; a part saved before opens as it looked, except that one already set to ASME now shows level dimension text. Not built: a single-stroke font, drawing languages in other scripts than Latin, other national standards, and your own line groups. Not tried: assembly drawings, the fonts' tolerance symbols and the DXF or DWG in other drafting programs.

## Choose the sheet size

On the drawing sheet, with nothing selected, pick {{ui:Sheet}} in the right panel: **A4, A3, A2, A1, A0** (ISO 216) or **ANSI A, B, C, D, E** (11 × 8.5 to 44 × 34 in). The views are laid out again at the largest ISO scale that fits, so a bigger sheet can show the part bigger.

**Long sheets.** For a long part, pick **A4×3** (630 × 297 mm), **A4×4** (841 × 297), **A4×5** (1051 × 297), **A3×3** (891 × 420) or **A3×4** (1189 × 420). The short side of the base sheet is taken three, four or five times; these are the elongated sizes of ISO 5457.

**A size of your own.** Pick **Custom size** and type the {{ui:Width}} and {{ui:Height}}, in millimeters or inches ({{ui:Unit}}), each from 150 to 5000 mm (5.91 to 196.85 in). The sheet is as typed, so a tall sheet is one whose height is the larger number; there is no separate orientation. The title block stays in the bottom right corner. A custom size is one paper for a printer or plotter that can take it; printing on a roll plotter has not been tried.

### Margins of the border (in the lab)

Below the sheet's projection, **Margins** has four boxes: **Left**, **Right**, **Top** and **Bottom**, the distance from the edge of the paper to the border line, 10 mm unless you change it (shown in inches on an inch drawing). Type a value and the border line moves; the title block, the revision table and the status stamp move with it, and the views stay where they are, so look over the sheet for a view that now lies under the title block. Each sheet has its own margins, a duplicated sheet copies them, and a drawing template carries those of sheet 1. A margin that would leave less than half the sheet inside the border is refused. With a border of your own in use the boxes are off: change its lines with {{ui:Edit border…}}. PDF, SVG, DXF, DWG and PNG show the border as on screen. A file with its own margins cannot be opened by an older PartCraft.

## Fill in the title block

The right panel's **Title block** fields go straight onto the sheet: {{ui:Title}}, {{ui:Drawing no.}}, {{ui:Revision}}, {{ui:Company}}, {{ui:Drawn by}}, {{ui:Checked by}}, {{ui:Approved by}}, {{ui:Date}} (year-month-day), {{ui:General tolerance}} and {{ui:Finish}} (the last two print just above the title block). Type in a box and press {{key:Enter}} or click away. An empty box leaves its cell blank, except:

- **Title** shows the part's name until you type one.
- **Date** shows today until you type one.
- **Revision** shows the newest revision in the list until you type one.

**Material** comes from the part: click empty space in the model, then pick {{ui:Material}} in the Part panel. The same material gives Measure's mass properties their density.

### What the title block fills in by itself

- **Material** is the part's: click empty space in the model, then pick {{ui:Material}} in the Part panel.
- **Mass** sits beside Material. It is the part's volume times its material's density, worked out again each time the part changes: grams under 1 kg, then kilograms; on an inch drawing, ounces under 1 lb, then pounds. With no material it shows a dash. On an assembly drawing it is the total of the parts in the parts list (reference bodies left out); a part with no material counts as 0 and the cell starts with ">=".
- **Title** shows the part's name (see above).

To use a different value, type it in the {{ui:Material}} or {{ui:Mass}} box (for example `0.8 kg`). A typed value is shown in bold, marked "(typed)", and printed as you typed it; the part's own value shows in the box in grey until then. {{ui:Reset}} beside the box brings the part's value back. A typed value stays when the part changes. Typed values are saved with the drawing in the part file; an older PartCraft opens the file and leaves them out.

## Drawing templates

A template keeps a drawing's look under a name. With nothing selected, scroll the right panel to **Drawing templates**.

- **Save as template**: type a name, then press the button. The template holds the sheet size and orientation of sheet 1, the standard, projection, line group, font, language, units, tangent edges, dimension text height, view label height, line colors and center mark settings, the **Company**, **Drawn by**, **Checked by**, **Approved by**, **General tolerance** and **Finish** boxes, and your own border if the drawing has one. Title, drawing number, revision, material, date and the views are not part of it.
- **Apply** puts the picked template on the drawing. The settings above and the own border are replaced (a template without a border removes the drawing's own one); title block boxes the template has filled are written over; views, dimensions and notes stay. {{key:Ctrl+Z}} brings the drawing back.
- **New drawing from it** starts the drawing again from the template. The section, detail, added views and sheets, dimensions and notes are removed; title block and revisions are kept. It asks first when there is something to remove.
- **Save to file** writes the picked template as a `.pctemplate.json` file, and **Read template file** adds it on another computer or after **Delete**. Given a `.dwg` or `.dxf` file, **Read template file** reads its border and title block onto the drawing and puts the file's name in the name box, ready for **Save as template**. The list itself is kept in this browser.

## Several drawings of one part or assembly

In the lab. With a drawing open and nothing selected, **Drawings** in the panel lists them. **New drawing** adds one (its sheet and settings start fresh), **Name** renames the one shown, **Showing** opens another, and **Delete drawing** removes the one shown (the last one stays). Every change is one Undo step, the drawings are saved in the part or assembly file, and an older PartCraft refuses a file with more than one.

## Symbols of your own

In the lab. Draw a symbol on the sheet with free lines and text, select it, type a name under **My symbols** and save it. **Place** puts a copy on the sheet of any drawing, which you can then move. To change a symbol, place it, edit it and save it again under the same name; copies already on drawings stay as they were. The list is kept in this browser.

### A logo in the title block

In the lab. In the drawing panel, under the title block boxes, {{ui:Logo}} takes a picture from your computer and puts it at the right end of the company cell of the built-in title block. It is kept in the part file as a small picture, goes into the PDF, SVG and PNG (a DXF or DWG of the sheet holds no pictures), and a drawing template keeps it. A drawing with your own border has no built-in title block: place a picture on the sheet there.

### Your own border and title block from SVG, DWG or DXF

**Read border from SVG, DWG or DXF** takes the lines and text of a file as the drawing's frame and title block, in place of the built-in ones. The file's page (its viewBox) is stretched to the sheet, so draw it at the sheet's size: an A3 border as 420 × 297 mm. A file whose proportions differ from the sheet's by more than 2 % is refused. A border made for A3 also fits A4 and A2, which have the same proportions; on a sheet of another shape the built-in border is drawn and the panel says so.

**From a DWG or DXF.** A file whose layout (paper space) holds the frame or a title block is read from that layout; otherwise model space is read. Lines, polylines, arcs, circles, text, multiline text and inserted blocks with their attributes are read. The file's units are used (millimeters when it names none). A drawing that fits the sheet keeps its real size: it stays where it was drawn when that leaves a margin from the lower left corner, and is centered otherwise. A larger one (or a very small one in a file without units) is scaled to fit inside a 10 mm margin. The message and the panel say the scale. A line of 0.4 mm lineweight or width or more takes the border pen. Arcs and circles become short straight pieces within 0.02 mm. Colors and line types are not kept. Hatches, pictures, dimensions, solid fills, viewports, splines, ellipses, leaders, tables, other object types and anything on a layer that is off, frozen or not plotted are left out, and the message counts them. An attribute whose tag is one of the names below (such as `TITLE` or `DRAWN_BY`) is filled from the title block. A file larger than 20 MB, or a border with more than 6000 line pieces or 200 text objects, is refused with the reason. Not tried: files saved by other CAD programs.

Write these as text in the file and they are filled from the title block: `{title}`, `{drawn_by}`, `{date}`, `{scale}`, `{sheet}`, `{material}`, `{number}`, `{revision}`, and also `{company}`, `{checked_by}`, `{approved_by}`, `{size}`, `{mass}`, `{tolerance}` and `{finish}`. In the lab, `{prop:Name}` shows the part's own field of that name and `{param:name}` a parameter (not on an assembly drawing). Each name must be written inside one text object.

**From an SVG.**

- Lines, rectangles, polylines, circles, arcs and curves are read; curves become short straight pieces. A line 0.4 mm wide or more on the sheet is drawn with the border pen, a thinner one with the thin pen. Colors and fills are not kept, so a filled shape shows as its outline.
- Pictures and embedded fonts are left out, and you are told. Text is written in the drawing's font. Text needs its size on the element or its group (`font-size`); sizes set only in a style sheet are not read.
- The units note and the "Drawn with" line move to the foot of the paper, under your frame.
- The views are still kept clear of the bottom right corner (180 × 40 mm), so with a larger title block, check your first drawing and move views off it.

**Try it.** Save these lines as a plain text file named `office-a3.svg`:

```
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 297">
  <rect x="10" y="10" width="400" height="277" fill="none" stroke="black" stroke-width="0.7"/>
  <polyline points="230,287 230,247 410,247" fill="none" stroke="black" stroke-width="0.5"/>
  <line x1="230" y1="267" x2="410" y2="267" stroke="black" stroke-width="0.25"/>
  <text x="234" y="260" font-size="7">{title}</text>
  <text x="234" y="280" font-size="4">{company}</text>
  <text x="406" y="280" font-size="4" text-anchor="end">Date {date}</text>
</svg>
```

1. Open the drawing of any part, with {{ui:Sheet}} at A3 landscape, and type a name in the {{ui:Company}} box.
2. Under {{ui:Drawing templates}}, choose {{ui:Read border from SVG, DWG or DXF}} and pick the file. The sheet now has your frame, with the part's name, your company and today's date in the block at the bottom right.
3. Type a template name and choose {{ui:Save as template}}. On another part's drawing, pick the name and choose {{ui:Apply}}: the same frame appears, filled in for that part.
4. {{ui:Remove own border}} brings the built-in one back.

The border is saved in the part file and is drawn on the sheet, in the PDF, SVG, DXF, DWG and PNG. An older PartCraft does not open a part with its own border. The list holds up to 40 templates, and saving under a name already there asks before replacing it. A border can hold up to 6000 line pieces and 200 text objects. Not tried: DWG or DXF files saved by other CAD programs, SVG files with pictures or embedded fonts made by other drawing programs, and templates on assembly drawings.

### Edit your border and title block

Once the drawing has its own border (read from a file, or from a template), a word 2 mm too low or a cell too narrow can be fixed on the sheet. Under {{ui:Drawing templates}}, next to {{ui:Remove own border}}, choose {{ui:Edit border…}}. The drawing is dimmed and only the border's words and lines can be picked. A drawing with the built-in border has no such button.

- **Pick and move.** Click a word or a line (Shift adds another). Drag to move. A picked line shows two end grips; a picked line that closes a box shows four corner grips. A curve of an imported file is many short lines, so a click picks one piece.
- **Snap.** With {{ui:Snap to the border}} ticked (the default), a moved word or line end snaps to line ends, line middles, the base line of another word and the start of another word; a small mark names the snap. Untick it to move freely.
- **Resize a box.** Pick a line of a cell and drag a corner grip. The two lines at the corner stay square, and every line end that sat on a moved side follows, so the cells stay joined.
- **Keys.** Arrow keys nudge the pick by 0.5 mm, with Shift by 5 mm. Delete removes it. Esc drops the pick, then leaves the mode. {{ui:Pick next word}} and {{ui:Pick next line}} pick with the keyboard.
- **A word.** Its text, {{ui:Height (mm)}}, {{ui:Alignment}} (left, middle, right) and {{ui:Bold}} are in the block. {{ui:Insert field}} puts a field such as the title into the text. A turned word can be moved and deleted; its alignment is not edited.
- **A line.** {{ui:Heavy line}} draws it with the border pen. {{ui:Add line}}, {{ui:Add box}} and {{ui:Add words}} add one in the middle of the view, ready to drag.
- **Fields.** The {{ui:Fields}} list names every field a word may hold, how many words use it and what it shows on this drawing. An unused field is marked.

Every change is one Undo step, and Undo and Redo work inside the mode. A change the border cannot hold (an empty word, a number out of range, more than 6000 lines or 200 words) is refused in words and nothing is saved. {{ui:Done}} leaves the mode; the drawing keeps the border, a saved drawing template carries it, and the PDF and other exports show it. The border is stored for its own sheet size and stretched to the sheet, so an edit made on an A3 border shown on A2 lands where you pointed.

## Add revisions

Under **Revisions**, click {{ui:Add revision}}. Each new row takes the next letter (A, B, C …, after Z comes AA) and today's date. Type what changed and who made the change. {{ui:Delete}} removes a row. The revision block in the top-right corner of the sheet lists them, oldest first, up to 20.

Sheet size, title block, revisions and material are saved in the part file, and each change is one step of {{ui:Undo}}.

## Status and stamp

A drawing can say where it stands, for example so that a copy sent out for a quote is marked **FOR REVIEW** across every sheet. This is in the lab.

On the drawing sheet, with nothing selected, the controls are in the right panel below the title block fields:

1. Pick {{ui:Status}}: {{ui:In work}}, {{ui:For review}}, {{ui:Released}}, {{ui:Obsolete}}, or {{ui:Other…}} with your own words (up to 40 characters).
2. The title block gets a **Status** cell beside **Rev.** (the **Material** cell becomes narrower to make room). {{ui:Status date}} is set to today each time you pick a status; type another as year-month-day if you need to.
3. To also write the status on every sheet, tick {{ui:Stamp the sheets}} and set it as below.
4. Choose {{ui:PDF}} to save the drawing.

Set {{ui:Status}} to {{ui:None}} to take the cell and the stamp off the sheets.

| Setting | What it does |
|---|---|
| {{ui:Stamp place}} | {{ui:Across the sheet}}: large pale letters at a slant, under the views, so dimensions stay readable. {{ui:Box in the corner}}: a framed box at the top right, moved left along the top when a view is there |
| {{ui:Stamp size}} | {{ui:Small}}, {{ui:Medium}} or {{ui:Large}} |
| {{ui:Stamp color}} | Red, orange, green, blue or grey |
| {{ui:Stamp field 1}} to 3 | Title block values written under the status with its date, for example {{ui:Drawing no.}} and the revision. The next field's list appears once the one before it is set |

The status is what is typed by whoever has the file. Nothing sets it, checks it or stops a change after {{ui:Released}}. Each change is one step of {{ui:Undo}}. [Export on every save](topic:export-files#export-on-every-save) can write the shop's files only when the status changes, or becomes {{ui:Released}}.

The status and stamp are in the PDF, SVG, DXF and DWG files of the sheet and in the DWG of the variant pack (which holds sheet 1). In a DXF or DWG the stamp is on its own layer, PC-STAMP, with solid letters in a light color. The four status words follow the app's language; your own words are written as typed, and the stamp shows them in capitals. An older PartCraft opens the file without the status and stamp, and drops them if you save it there. Assembly drawings have no status setting.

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

## Add a stepped section

A stepped section (an offset section) has a cutting line that jogs, so one section goes through features that are not in a line, such as two holes in different places. It has legs that run the same way, joined by steps square to them. This is in the lab. For a worked example see [Cut a stepped section, open a window and look square at a sloped face](topic:stepped-section).

1. Choose {{ui:Add view}}, then {{ui:Stepped section}}.
2. On a view, click where the first leg starts and ends. A first leg within a few degrees of level or upright is made exactly so.
3. Click across to where the next leg runs, then where that leg ends. A click that would make a step not square, or a leg not parallel, is moved, and the status line says so.
4. Repeat for more steps (up to ten legs), then press **Enter**, double-click, or choose {{ui:Finish the line}} in the panel. **Backspace** takes back the last point; **Esc** gives the tool up.

The pieces are laid side by side as one flat section. Only cut material is hatched, so holes and pockets the line passes through stay clear, and no line is drawn where two pieces meet at a step. The cutting line on the parent view has thick strokes at its ends and corners and the letter at both ends. The section follows the part. Where a step falls is yours to choose: nothing warns when it passes through a hole.

## Show the cut shape alone (removed and revolved sections)

A cross-section of an arm, rib or spoke often needs only the shape on the cutting plane, without anything behind it. This is in the lab.

1. Choose {{ui:Add view}}, then {{ui:Removed section}} or {{ui:Revolved section}}.
2. On a view, click two points of the cutting line across the part you want cut, one on each side of it.

- A **removed section** shows the cut shape, hatched, as a view of its own with its letters (Section C-C) and its own letters at the cutting line. It is not lined up with the view it was cut from: drag it anywhere, move it to another sheet, or give it its own **View scale**.
- A **revolved section** is the same shape turned onto the view, centred on the cutting line, at that view's scale. It has no letters. A center line marks the cut, and the lines of the view under it are broken, with a wavy line at each side of the gap. Untick {{ui:Break the view under it}} to keep those lines.

In the panel of any section drawn along a line, **Shows** switches between the whole section, the cut shape placed anywhere and the cut shape turned onto the view. **Look the other way** mirrors the shape, and **Cut at height (mm)** or **Cut at across (mm)** moves the cut. A revolved section moves with its cut; it cannot be dragged.

Only the outlines the cutting line reaches are drawn, so make the line just long enough. The line does not limit the depth: anything further back that the plane cuts within the line's length is drawn too. A cross-section follows the part like any section. No further view can be taken from it (a removed one can be enlarged with a detail view or shortened with a break). A part file with these views opens in an older PartCraft, which draws the whole section in their place and forgets the setting if you save there.

### On a stepped or angled line

First make a [stepped section](topic:drawing-pdf#add-a-stepped-section) or an [aligned section](topic:drawing-pdf#add-an-aligned-section), then choose what it shows in its panel under **Shows**. This is in the lab.

- **Cut shape only, placed anywhere** draws the cut faces of every leg as the whole section places them, side by side or with the second leg turned flat, and nothing behind them.
- **Cut shape only, turned onto the view** lays each leg's shape on its own leg of the cutting line, so an angled line gives two shapes at their angle and a stepped line gives shapes at different levels.
- A turned shape is only offered where it shows the part truthfully. The bend of an angled line, and every step of a stepped line, has to be in a hole or a gap, and the shapes of two legs must not lie on top of each other. Otherwise the choice is refused, the section stays as it was and the status line says why. If the part changes later so that this is no longer so, the revolved section is not drawn and the panel says why; change the line, or choose the shape placed anywhere.
- With the exact solid kernel, stepped sections are listed as not made, whatever they show.

## Add detail views

1. Choose {{ui:Detail}} in the toolbar. For the first one you can also set **Detail B** in the panel to the view to enlarge.
2. For a round detail, click the center of the area to enlarge, on that view. A circle marks it, and the enlarged view appears with its own letter and scale, for example "Detail B (2:1)".
3. Set **Detail radius (mm)** for the size of the circle and **Detail scale** for the enlargement: 2, 4, 5 or 10 × the sheet. The first detail's settings are in the Drawing panel; for the others, click the view.

Choose {{ui:Detail}} again for each further one. A detail can be taken from any view except the isometric, a flat pattern or another detail.

### A rectangle or an outline

While the Detail tool is on, pick **Region** in the panel: **Circle**, **Rectangle** or **Outline**.

- **Rectangle**: drag a rectangle on the view, or click two opposite corners.
- **Outline**: click the corners one by one, then press Enter, click the first corner again, or choose **Close the outline**. An outline that crosses itself is refused.

To change a detail afterwards, click the enlarged view. Grips show on the view it was taken from: drag a corner or a point, or a circle's middle and edge. **Region** switches the shape; **Draw again** draws a new rectangle or outline in place of the old one.

**Border** sets how the region is marked, on both views: **As the region**, a **Circle** round it, or **Hidden**. The letter stays on the parent view when the border is hidden.

A rectangle detail also has its width and height in the panel. Rectangle and outline regions and the border choice are in the lab. A part file that uses them is refused by an older PartCraft, which would draw a round detail instead. An outline has straight sides only. Not tried yet: detail views of an assembly drawing, a rectangle or outline taken from a section view, and dragging the grips by touch.

## Set a view in any orientation

A view does not have to look from the front, top or a side. This is in the lab.

**From the 3D view.** Turn the model in the 3D view until it looks the way you want, choose {{ui:Drawing}}, then {{ui:Add view}}, then {{ui:From 3D view}} (also in the sheet panel's {{ui:Add view}} list). The view, named "Turned view", looks exactly as the 3D view does. It is drawn without perspective, with hidden lines.

**Turn by an angle.** Select a turned view, or an added standard view (Front, Back, Left and so on), and use the turn buttons in its panel. {{ui:Turn by (°)}} is the step: type any angle, then press plus or minus beside {{ui:Across}}, {{ui:Up}} or {{ui:Looking}}. A positive angle turns the part by the right-hand rule: about {{ui:Across}} and {{ui:Up}} about the view's own horizontal and vertical axes, and about {{ui:Looking}} counterclockwise on the paper. {{ui:Look as the 3D view does}} points the view the way the 3D view looks now. The front, top, right and isometric views that a new sheet starts with cannot be turned: add a view from the list and turn that one.

**Looking straight at a face** is the view on a face, under the auxiliary view below. A view on a face cannot be turned.

**Projected views.** Select a view and choose {{ui:Projected view}} in its panel, seen from the right, the left, above or below. It is lined up with its parent and turns when the parent turns. Sections, details and auxiliary views taken from a turned view turn with it too; a section line keeps its place on the parent, so check it after turning.

**Dimensions** stay on their edges when a view turns. In a turned view, and in views taken from it, a figure that is not the true length has "(not true length)" written after it, and an angle that is not the true angle has "(not true angle)". The same words are in the PDF, SVG, DXF and DWG files. A radius or diameter of a circle seen at a slant is still the true size, but its leader is drawn to a round circle, so dimension circles in a view that faces them.

A part file with a turned or projected view is refused by an older PartCraft. Not tried yet: assembly drawings.

## Add an auxiliary view

An auxiliary view looks square to a sloped edge, so a sloped face shows its true shape. Choose {{ui:Add view}}, then {{ui:Auxiliary view}}, and click the edge on a view. The new view is placed in line with that view, on the side it is seen from, with an arrow and its letter at the edge. **Look from the other side** in its panel turns it round.

**Square to a face.** To see the true shape of a sloped face, choose the face instead of an edge (this is in the lab):

1. In the model, click one flat face of the part.
2. Choose {{ui:Drawing}}.
3. Choose {{ui:Add view}}, then {{ui:Auxiliary view}}. The view is made at once, looking square to that face, and is named "View on face" with its letter.

It is placed in free space toward the right of the front view and is not tied to a projection line, so it can be dragged anywhere. It follows the face when the part changes; if the face is gone, the drawing lists the view as not made. A curved face is refused. The face is used once: choose {{ui:Auxiliary view}} again to click an edge. This is for part drawings.

## Open a broken-out section

A broken-out section opens a round window in a view to show what is inside, without a separate view.

1. Choose {{ui:Add view}}, then {{ui:Broken-out section}}, and click the middle of the area on a view.
2. Click the view to set the window's middle, **Detail radius (mm)** and **Cut down to (mm)**: how far toward the viewer the material is kept, measured along the viewing direction. It starts at the middle of the part.

The window is hatched where it cuts material and has a wavy edge. The small x in the panel removes it.

**A rectangle or your own outline.** The window does not have to be round (this is in the lab):

- {{ui:Broken-out rectangle}}: click two opposite corners. In the view's panel, set its middle, **Width (mm)**, **Height (mm)** and **Cut down to (mm)**.
- {{ui:Broken-out outline}}: click the corners one after another, then press **Enter**, click the first corner, or choose {{ui:Close the outline}}. Tick {{ui:Smooth}} in the panel (while drawing or later) for a curve through the corners; the cut follows the same curve. An outline that crosses itself is refused.

These two have a plain thin edge. Inside the window the material is cut down to the depth, as in the round one. A window belongs to one view; it cannot run across two.

**On a section view.** A window can also be opened on a section view (a section you drew, or Section A-A), and the section itself stays as it is outside the window (this is in the lab). Choose any of the three window tools and draw on the section view. In its panel, **Depth below the cutting plane (mm)** says how far into the part the material is cut away, measured from the plane the section was cut on. It starts at a quarter of the part's size. The newly cut faces at the bottom of the window are hatched like the rest of the section, and the hatching of the section itself stops at the window's edge. It works on stepped and aligned sections too: the window is cut in the section as drawn. The SVG, DXF and PDF of the sheet carry it.

On a section view, a depth that goes right through the part opens the window completely and leaves nothing to hatch. With the exact solid kernel, only round windows on a plain section are made; others on a section are listed as not made. In an assembly drawing that cuts part by part, windows on stepped and aligned sections are not made.

## Shorten a long view with a break

1. Choose {{ui:Add view}}, then {{ui:Break a view}}.
2. Click where the part left out starts, then where it ends, on the same view. Two clicks side by side leave out a width; one above the other, a height.

The view is drawn with a 6 mm gap between two zigzag lines, and the sheet's scale is picked for the shorter view. Dimensions keep the part's true sizes. A break on the front view is carried to the top view (widths) and the right view (heights) while they are lined up with it. Click the view to type the exact start and end, or to remove the break with the small x. A view can have several breaks that do not overlap.

## Add the flat pattern of a sheet metal part

Choose {{ui:Add view}}, then {{ui:Flat pattern view}}. The view shows the flat outline with the bend lines as chain lines, each noted with its direction, angle and radius, and the flat's overall size under it. It is the same flat pattern as in [Sheet metal](topic:sheet-metal), so it needs a sheet metal part; where the flat cannot be made, the drawing says why and draws no flat pattern.

## Add other views

In the Drawing panel, **Add a view** puts a front, back, left, right, top, bottom or isometric view on the sheet shown. Use it to build up further sheets.

The list also offers every view you saved by name with {{ui:Views}} (**Saved view:** and its name). The new view looks the way that saved view looks and leaves out the bodies that view hides; the sheet picks its own scale. {{ui:Follow this saved view}} is ticked: when you update the saved view, the drawing view changes with it. Untick it and the view keeps what it has. If the saved view is deleted, the view stays as last drawn and its panel says so. A view added from another view's side or cut from it leaves out the same bodies. Sketches and planes are not part of a drawing view. Views added before this stay as they were. (The bodies part is in the lab.)

## Move, line up and remove views

- **Drag** a view to move it. Click it to select it; the arrow keys then move it 1 mm, and {{key:Delete}} removes it (with the views made from it). {{ui:Undo}} brings it back.
- A **projected view** (top and right from front; a section or auxiliary view from the view it was taken from) only moves along its projection line, and moving its parent takes it along. In the view's panel, **Line up** can break that (**Not lined up**), restore it (**Projected from …**), or set the view **Level with** or **Above or below** another view.
- A view that is not lined up can end up on the wrong side of the view it was taken from: a view seen from the right belongs to the right of it in third angle, and to the left in first angle. A small warning triangle then stands beside its name on the screen (never in an exported file), and the view's panel says which side it belongs on. **Put it back** sets it on its projection line on that side with **Line up** on again, and one **Undo** returns it to where you had it.
- **View scale** gives a view its own scale, written under it. Pick {{ui:Other…}} at the end of the list to type one: `1:3`, `3:1`, `1/3` or `0.3`, from 1:1000 to 100:1. {{key:Enter}} or leaving the box applies it and {{key:Esc}} goes back to the list. A view with a scale of its own that differs from its parent's no longer lines up with it. **Middle across (mm)** and **Middle up (mm)** place it exactly.
- A main view you delete is listed in the panel as removed, with **Show** to bring it back.

## Rename a view

PartCraft names each view itself: **Front view**, **Section A-A**, **Detail B**. To give a view a name of your own:

- Select the view and type in **Name** in its panel. The grey text in the empty box is the automatic name.
- Or, in the view list of the sheet, double-click a name or choose {{ui:Rename}}. {{key:Enter}} takes the new name, {{key:Esc}} leaves the old one.

The name is written under the view, in the list, in status messages and in every file you export from the sheet (PDF, SVG, PNG, DXF and DWG). It is written as you typed it: it is not translated, and the ASME setting does not put it in capitals. A view at its own scale keeps the scale after the name, and the SCALE line of an ASME detail stays beneath it. Clear the box to have the automatic name back.

- A view projected from a named view takes that name into its own automatic name in the list.
- Renaming a section, detail or auxiliary view does not change its letter: the marks on the parent view stay as they were.
- A name is one line of up to 80 characters. A longer one is cut, and PartCraft says so.
- The name is kept with the part, goes along when you copy the view or duplicate the sheet, and one {{ui:Undo}} takes one rename back.
- A revolved section has no name under it; its name shows in the list and in messages. Views of an assembly drawing cannot be renamed.

A part that has a named view cannot be opened by an older PartCraft, which would lose the name.

## Use more than one sheet

- Choose {{ui:Add sheet}} (in the panel or in the {{ui:Add view}} menu). **Showing** picks the sheet you are working on.
- Each sheet has its own **Sheet** size, **Orientation** (landscape or portrait) and **Sheet scale**. {{ui:Other…}} at the end of **Sheet scale** takes a typed scale, such as `1:2.54`; every view without a scale of its own follows it, and the title block says it. {{ui:One-step drawing}} and the automatic scale keep to the standard series. A file with a typed scale cannot be opened by an older PartCraft.
- Select a view and use **On sheet** to move it, or **Copy to** to put a second copy on a sheet (the same sheet works too). A copy of a section or detail keeps its letter: it is the same view shown again, and you can give it its own scale.
- {{ui:Delete sheet}} removes a sheet; its views go back to sheet 1.
- {{ui:Duplicate sheet}} makes a second copy of the sheet shown, right after it, with everything on it: views with their breaks and broken-out sections, dimensions, center marks, symbols, notes, tables, pictures and lines. A copied section, detail or projected view belongs to the copied view it comes from, and both sheets follow the part. One {{ui:Undo}} removes the copy. A view whose parent is on another sheet keeps that parent. The title block, revision table, hole table, hole dimensions and an assembly's parts list exist once per drawing and are not copied.

## Snap to a grid

Tick **Snap to grid** in the Drawing panel and type the **Grid spacing (mm)** (0.5 to 200; 10 to start with). The setting belongs to the drawing and is saved with the part; it is off until you tick it.

- A dragged view moves so that its middle stands on a grid point. A view lined up with another one still follows that one in the lined-up direction.
- Notes, tables, pictures, tags, leader and balloon texts, symbols and dimension figures go on a grid point when you place or drag them. Several selected things move together by the same step.
- Arrow keys and typed positions stay exact. An alignment line, where a thing is put on one, wins over the grid.
- The faint grid is on the screen only. It is never in the PDF, SVG, DXF, DWG or PNG.

## Select several things with a box

With no tool active, press on empty paper and drag: every note, symbol and added thing that lies wholly inside the box is selected (dimensions and views are not). Hold {{key:Shift}} to add to what is selected. Then drag them together, or use {{ui:Copy}}, {{ui:Duplicate}} or {{ui:Delete}} in the panel. What you copy or duplicate stays on the clipboard while PartCraft stays open in this tab, so you can open another part, open its drawing and {{ui:Paste}} them there. A symbol or leader pasted into another part goes onto a view of that drawing and lets go of the edge it held. On a touch screen a one-finger drag on empty paper pans instead.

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

Drag a symbol to move it; its leader stays on the point. With a symbol selected, the arrow keys nudge it 1 mm. {{key:Delete}} or {{key:Backspace}} (or {{ui:Delete}} in the panel) removes it; {{ui:Done}} or {{key:Esc}} deselects it. Every change is in the undo list. A view's name under it (also a section's or a detail's) can be dragged the same way, or nudged with the arrow keys, to get it out of the way of a dimension: the view stays, and the name keeps its distance from the view when you move or rescale the view. {{ui:Reset label position}} in the panel puts it back. PDF, SVG, DXF and DWG draw it where you left it. A name you have moved also stays put when you change the {{ui:View label height (mm)}}.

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

### Frame on a dimension

In the lab, on a part's drawing. Select a dimension (diameter, radius, linear, callout or one brought from the part) and choose {{ui:Add tolerance frame}}: the frame appears under the figure, turned as the figure is, with no leader. Choose its characteristic, value and datums as for any frame. A frame already on the sheet gets the same hold with **Attach to a dimension** in its panel (a dimension of the same view).

- It moves with the dimension, hides when the dimension hides (for example with a hidden body), and is deleted with it. A second frame on the same dimension stands under the first.
- Drag the dimension, not the frame. **Detach** lets the frame go: it stays where it is, with a leader again.
- A copied sheet keeps each frame on the copied dimension. A frame copied and pasted by itself is free.
- An older PartCraft says that a file with such a frame is newer.

Assembly drawings have no dimensions, so there is nothing for a frame to hang on there.

### Surface finish

| Setting | Choices | Default |
|---|---|---|
| **Ra (µm)** | Roughness average | 1.6 |
| **Process** | any process, machined, no material removed | machined |
| **Note** | Up to 40 characters, such as a lay or a process | |
| **Roughness figure**, **Lay of the surface pattern**, **Machining allowance** | Ra or Rz; the lay symbol; an allowance in mm | Ra, not given, none |

### Edge symbol

An edge symbol tells the machinist whether an edge may keep a burr or must be broken, and by how much. Choose {{ui:Edge}} in the toolbar (or **Edge symbol**), click the edge on a view, then drag the symbol where you want it. It appears as material removed, -0.3.

| Setting | Choices | Default |
|---|---|---|
| **Edge** | **Material removed (-)**: the edge must be broken. **Burr may stay (+)**: a burr or passing may stay. **Either (±)** | Material removed |
| **Size (mm)** | 0.01 to 10 | 0.3 |
| **Second limit (mm, 0 = none)** | A second, smaller size. The two are written one over the other, upper limit first: +0.5 over +0.2, or -0.2 over -0.5. Either writes one value only | none |
| **Direction** | **Not set**: the value is in the corner of the mark. **Upright stroke**: the value is left of the upright stroke. **Level stroke**: the value is under the level stroke | Not set |
| **General: all other edges (no leader)** | The one symbol that covers every edge without its own. It has no leader and stays where you put it when a view moves. Drag it beside the title block | off |
| **Note** | Up to 40 characters, written to the right of the mark | |

What is drawn: two strokes meeting at a right angle, one upright and one level, with the value or values beside them, and a leader from the corner to the edge. This is our drawing of the common form of the symbol. It is not checked against the text of ISO 13715, and no other parts of that standard are drawn (no circle for "all around", no separate inner and outer edge indications, no sharp-edge callout). The values are in millimeters, also on a drawing shown in another unit. PDF, SVG, PNG, DXF and DWG have the symbol. A part file with an edge symbol needs this version or later.

Symbols copy and paste ({{key:Ctrl+C}}, {{key:Ctrl+V}}). Notes, leader notes, tables, hatching, pictures, welding symbols and free lines are in the {{ui:Annotate}} menu: [Notes, tables, hatching, pictures and symbols](topic:drawing-notes). Revision tags and Issue revision: [Assembly drawings and revisions](topic:assembly-drawing).

With nothing selected, the panel lists **Notes on the sheet**, each with **Select**.

## Export the PDF

Choose {{ui:PDF}} in the toolbar, {{ui:Export PDF}} in the panel, or {{ui:Export}}, then {{ui:Drawing (PDF): views, section, detail, GD&T}} from the model. The PDF downloads as `<part name> - drawing.pdf` with one page for each sheet, each at its own size, and the status bar lists what is on it.

Print it at "Actual size" on paper of the sheet's size to keep the scale true.

## Print the drawing

Press {{key:Mod+P}}, or choose {{ui:Print}} in the toolbar beside {{ui:PDF}}. The browser's print window opens on the same PDF that {{ui:PDF}} saves, with every sheet, in black when **Print in black** is on. {{key:Mod+P}} also works outside the drawing sheet when the open part or assembly has a drawing; a part without one says so in the status bar.

In the print window set the printer to actual size (100%) and to the sheet's paper. PartCraft cannot check what the printer does with the page.

In SuperCad Studio the drawing goes to the system's default printer after a question, or is saved as a PDF to print where the system cannot take a PDF directly. This has not yet been checked in Studio.

## Export chosen sheets, and PNG pictures

With nothing selected on the drawing sheet, choose {{ui:Export chosen sheets…}} under **Other formats**. Tick the sheets you want, pick **PNG, PDF, SVG, DXF** or **DWG**, and choose {{ui:Export}}. A PDF holds the ticked sheets as its pages; the other formats give one file, or a zip file with one file for each sheet when you tick several. A sheet keeps its own number in the title block and in the file name.

A PNG is a picture of the sheet at 96, 150 or 300 DPI: an A3 sheet at 150 DPI is 2480 × 1754 pixels, and the dialog shows each sheet's size in pixels before you export. The largest picture made is 80 million pixels, or 16,384 on the longer side; for a sheet too big for the resolution you chose, the resolution is lowered and the dialog and the status bar say so. Words in a PNG are drawn with the fonts of your computer. A PNG does not carry the stamp that **Check an export** reads. Very large pictures may run out of memory on a small computer and have not been tried.

## Other formats: SVG, DXF and DWG

The same sheet can be saved as three other files. Choose {{ui:SVG}}, {{ui:DXF}} or {{ui:DWG}} in the toolbar, or under **Other formats** in the panel (with nothing selected). Part drawings and assembly drawings both have them. Each file holds what the PDF page holds: the views with their hidden lines, section hatching, dimensions, notes, tables, balloons and the parts list, the border, the title block and the status stamp.

| File | For | What is in it |
|---|---|---|
| **SVG** | A web page, or a vector drawing program | The sheet at its paper size in millimeters, sharp at any zoom. The words stay words, so they can be selected and searched. Pictures on the sheet are inside it |
| **DXF** | 2D drafting programs and shops | R2000. The sheet at full size in model space, 1 unit for 1 mm on the paper, with a layer for each kind of line |
| **DWG** | 2D drafting programs that work in DWG | The same as the DXF, as an R2000 DWG |

The layers are PC-VISIBLE, PC-HIDDEN (dashed), PC-THIN (dimensions, hatching and table lines), PC-CHAIN (center and cutting lines), PC-BORDER, PC-FILL (arrowheads), PC-TEXT and PC-STAMP. A layer is there only when the sheet has something on it. With [model line colors](topic:drawing-notes), a colored kind's layer has that color, to the nearest color number; section lines and hatching are then on PC-SECTION and colored tangent edges on PC-TANGENT.

- The file is named like the PDF: `<part name> - drawing.svg`, or `<assembly name> - assembly drawing.dxf`.
- With several sheets, the buttons save the sheet shown, and the file name ends with its number. To save every sheet, set **Sheets** (under **Other formats**) to **All sheets (zip)**: one zip file with one file for each sheet.
- The status bar says the file's name, the sheet size and how many lines and words it holds.
- In a DXF or DWG the dimensions are the lines and figures you see, not dimension objects, so they do not follow when you stretch the geometry there. Pictures on the sheet are left out, and the status bar says how many.
- The words use the font you pick in Drawing settings (Helvetica or Arial by default). A computer or program without them shows another font, which can change how wide the words are. This has not been tried in other drafting programs.

## Limits

| Not built yet | Do this today |
|---|---|
| Ordinate and arc-length dimensions placed by clicking, and built-in fit tables | See the limits in [Dimension a drawing](topic:drawing-dimensions) |
| A pictorial view in perspective; a cutting line with more than one bend; steps that are not square to the legs; a broken-out area drawn across two views | Use two sections or two broken-out windows |
| True arcs in views with the mesh kernel | Views are drawn from the facets |
| Other fonts in sheet notes, and solid fills you draw yourself | Add them in another program, from the SVG, DXF or DWG |
| Dimensions in a DXF or DWG as dimension objects; one view alone as a file | Dimension again in the other program; for one view, put it alone on its own sheet and save that sheet |

Characters outside the Western European set print as "?" (the PDF uses the reader's built-in Helvetica). The GD&T symbols are drawn as lines, so they print in any reader. A part file with added views or sheets is meant for this version or later: an older PartCraft does not show them.

## Let the sheet do it

- **Sheet › Automatic** picks the paper for you: the largest standard scale up to 1:1, on the smallest A-size sheet that holds the views at that scale (the list shows which one it took).
- **Dimension the holes** dimensions the holes on the view that sees most of them end-on: a center mark on each, one callout per size ("2× Ø6 THRU" with a leader), and their positions measured from the view's lower-left corner. The overall width, height and depth are there unless you untick {{ui:Overall dimensions drawn by the sheet}}.

