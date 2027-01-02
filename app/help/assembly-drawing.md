---
title: Assembly drawings, balloons, parts list and revisions
summary: Draw an assembly with several views, place balloons by hand or automatically, reorder, renumber and edit the parts list, tie revision tags to the revision table and issue a revision.
section: tasks
order: 143
keywords: assembly drawing, balloon, balloons, auto balloon, item number, parts list, bill of materials, renumber, edit parts list, dimension on an assembly drawing, distance between two parts, exploded view, revision, revision tag, revision table, issue revision, drawing sheet of an assembly, revision table columns, column headings, column width
---

In an assembly choose {{ui:Drawing sheet}} (in the toolbar, or in the **Bill of materials** panel). The first time, PartCraft makes a drawing with the front, top, right and isometric views and the parts list. It is saved in the assembly file with {{ui:Save}}. {{ui:Back}} returns to the assembly. Making and changing the drawing are steps of the assembly's {{ui:Undo}}.

The views are made from the parts' facets (the mesh kernel), so round edges are drawn as short straight lines. Nothing on an assembly drawing is exact.

## A drawing file of its own

In the lab. The drawing of an assembly can also be a file of its own (`.partcraft-drawing.json`). It holds the sheets, a link to the assembly file and a copy of what was last drawn. It holds no parts, and it never writes the assembly.

### Make one

- With the assembly open, choose {{ui:New drawing file…}} among the drawing tools. It starts with one sheet, the isometric view and the parts list; add the views you want. The assembly is saved first if it has changes, because the drawing links to the file.
- Or choose {{ui:Drawing of an assembly…}} in the File group and pick the assembly file.
- A drawing file kept from before opens with {{ui:Open}} (or {{key:Mod+O}}).

Only the sheets are offered in a drawing file. The panel on the left lists them and shows the linked assembly and its state: **up to date**, **changed**, **missing** or **not read yet**. Views, balloons, dimensions, the parts list, notes and PDF, SVG, DXF and DWG work as on an assembly's own drawing. {{ui:Save drawing file}} saves it.

### When the assembly is saved

With **Redraw by itself** (the usual choice) the drawing is drawn again; with **Ask** a bar offers {{ui:Redraw}}. The sheet and the zoom stay, a redraw is one step of {{ui:Undo}}, and it waits while you drag or type. Balloons stay on their parts; one whose part is gone stays on the sheet, marked, and the status line says how many.

How the drawing learns of a save:

- Saved in PartCraft in the same browser, in another tab or window: at once.
- Changed some other way (a shared folder, another program): where PartCraft can read the file again without asking, it looks every few seconds and when the window comes to the front.
- Where the browser allows a file to be read only when you pick it, press {{ui:Update}}, or {{ui:Point to the file…}} and choose it.

### When the assembly file is not there

The drawing opens from its copy, and every sheet says **Out of date**. Notes and the title block can be edited and PDF saved, with that mark; views and new dimensions wait for the assembly. The dimensions already there keep their figures. {{ui:Point to the file…}} links it again. Linking to a different assembly asks first and rebuilds the parts list; check the dimensions afterwards, because they are measured again on the parts of that assembly.

### Templates

{{ui:Save as a drawing template}} keeps the sheets, title block, view places, scales and parts list columns, without the link, the balloons and the dimensions on the parts. {{ui:New drawing file…}} then offers it and fills it from the assembly, with balloons on the views that had them. Templates are kept in this browser.

### Move sheets out, bring sheets in

{{ui:Move the sheets out…}} on an assembly with a drawing makes a drawing file with those sheets and removes them from the assembly, in one step of {{ui:Undo}}. {{ui:Bring sheets in…}} takes a drawing file of the open assembly and adds its drawings to the assembly; the file is left as it was. A drawing kept inside the assembly works as before.

## Views

Use the same tools as on a part's drawing: add standard views, more sheets, detail, auxiliary, section, broken-out and break views, drag views and set their scales ([Make a drawing](topic:drawing-pdf)). A section cuts the parts and hatches each one its own way (below). If the assembly has an exploded view, **Isometric view shows** lets the isometric view show it, with chain lines from where each part sits. The views follow the assembly: move a part, and the drawing is drawn again.

Notes, tables, hatching, pictures, symbols and free lines work as on a part: [Notes, tables, hatching, pictures and symbols](topic:drawing-notes).

## Dimensions

In the lab. The {{ui:Dimension}} menu in the toolbar works on an assembly drawing as on a part's drawing for {{ui:Dimension}}, {{ui:Level dimension}}, {{ui:Upright dimension}}, {{ui:Aligned dimension}}, {{ui:Angle dimension}}, {{ui:Radius dimension}}, {{ui:Diameter dimension}}, {{ui:Chain dimensions}} and {{ui:Baseline dimensions}}: click a corner, a center or an edge of one part, then one of the same or another part, then where the figure goes. See [Dimension a drawing](topic:drawing-dimensions).

- A dimension holds on to the placed parts it was clicked on. Move a part, change a joint or edit the part, and the figure is measured again.
- Select a dimension for its tolerance, decimals, text height, direction and ends, and to hang a [tolerance frame](topic:drawing-pdf) on it. Drag the figure to move it.
- If a part or an edge it holds is gone, the dimension stays and its figure is marked **(?)**. It is then drawn to where that part stood when the dimension was placed. Choose {{ui:Attach again}} or delete it.
- They are saved with the drawing, in the assembly file or the drawing file, and go to the PDF, SVG, DXF and DWG.

Dimensions go on the standard views, added views, sections and details. Isometric views and their details take none, because lengths are not true there and the view can show the parts pulled apart; an aligned section takes none either. Every dimension holds a part: a point of a line you drew, or a phantom line of another state, cannot be dimensioned. Where several edges lie over each other the one nearest to you is taken; {{key:Tab}} does not step through them here. Figures are in millimeters. An edge made by a cut in the assembly cannot be clicked, and an edge that such a cut takes away counts as gone.

## Hidden and tangent edges part by part

Select a view and open {{ui:Per part}}: each placed copy has its own {{ui:Hidden lines}} and {{ui:Tangent edges}} choice. {{ui:Reset}} puts them back. See [Drawings](topic:drawing-pdf).

Each row also has an eye (in the lab): close it to leave that placed copy out of this view only, and {{ui:Show all}} to bring every copy back. The last shown copy cannot be closed. Balloons and leaders on a hidden copy are not drawn in that view and come back with it. The parts list counts the whole assembly, so closing an eye does not change it.

## Hatching in a section: one hatch per part, and parts left uncut

In the lab. In a section, an aligned section and a broken-out section of a new assembly drawing every part has a hatch of its own, taken from its item number in the parts list: lines at 45°, 135°, 30°, 120°, 60° and 150°, 2.5 mm apart, then the same angles 3.75 mm apart, then 5.6 mm. Every copy of a part has the same hatch, in every section of the drawing.

With nothing selected, the panel has **Hatching and uncut parts**:

- **A hatch of its own for each part**: switch it off and every part is hatched alike.
- Click a part's angle and spacing to choose its **Pattern**, angle and **Line spacing (mm)** yourself. **Automatic** puts it back. Giving a part another item number changes its automatic hatch; moving its row does not. Hatches you chose stay.
- **Left uncut**: tick a shaft, a pin or a rib and it is drawn whole, with its visible edges, in every section. The cut faces of the other parts stop at it.
- **Leave standard fasteners uncut**: screws, nuts and washers that come from the standard parts, or that are [marked as fasteners](topic:assembly-bom-explode), are drawn whole.

Select a section view, or a view with a broken-out section, and tick **This view has its own list** to give it uncut parts of its own in place of the drawing's.

A part left uncut is shown whole when the cut leaves any of it; one that lies entirely on the cut-away side is not shown. A drawing saved by an earlier PartCraft opens as it was, with every part cut and hatched alike: tick the two switches to change that. A part's own drawing can hatch its bodies one by one with Exact Solids: see [Look inside with a section view](topic:section-view). There is no hatch by material.

## Balloons

- {{ui:Auto balloons}}: one balloon for each parts list row that has none yet, on the view you selected (else the isometric view). Balloons already on the drawing are not moved. A part that cannot be seen in that view is named in the status line.
- {{ui:On a line:}} Above, Below, Left or Right of the view puts the new balloons on a new alignment line, evenly spaced, in the order of their parts. Add a balloon to that line later and all of them are respaced. See the help topic: Alignment lines (in the notes and symbols topic).
- {{ui:Place a balloon}}: click a part on a view, then click where the balloon goes.
- Drag a balloon to move it. It keeps its place: it stays the same distance from the point it points at when you move the view or the part.
- A balloon shows its part's item number from the parts list.
- If its part is removed from the assembly, the balloon stays, shows **?** and is outlined in red. Select it and choose {{ui:Point at another part}}, or delete it. On a part's own drawing a balloon on a body (a line of the bodies list) has {{ui:Point at another body}} in its panel (in the lab): click the other body on a view and the number becomes its line.

Balloons go on standard, isometric, auxiliary and detail views, not on sections. A balloon points at a place on one part; it does not check afterwards that the place is still visible.

## The parts list

One row for each part, with its quantity. In the right panel:

- The arrows move a row up or down. Its number stays with it.
- {{ui:Renumber in this order}} numbers the rows 1, 2, 3 from the top. Type a number to give a row that number; the row that had it takes the old one.
- A part added later takes the next free number. A removed part's number is not given to another part until you renumber.
- {{ui:Edit table}} types over the part number, name, description, supplier, material, quantity or mass of a row. What you type is kept on the drawing only: the parts are not changed. {{ui:From the model}} puts the parts' own values back. A quantity you typed no longer follows the assembly.
- {{ui:Add row}} adds a row of your own (grease, a label). Tick the columns to show.
- {{ui:Save CSV}} saves the list as it is on the drawing.

An assembly drawing can also hold a table of the placed parts and the configuration each is in: {{ui:Drawing: table}}, click a spot, under **Table of** pick **The placed parts and their configurations**. It has a row for each part, with its quantity and the configuration in use (**As saved** when none was chosen), then any of the parts' own properties you tick as columns. It follows the assembly when parts, configurations or properties change. It is a separate table from the parts list below.

The table stands above the title block and grows upward; drag it to move it. If it does not fit, the last row says how many rows are not shown. It lists parts, not sub-assembly lines, and it is not split over sheets.

When parts are [marked as fasteners](topic:check-assembly#find-fasteners), the parts list panel has {{ui:Group fasteners}} (after the other parts, under a heading) and {{ui:Leave out fasteners}}. Both are kept with the drawing. Item numbers stay with their parts until you renumber. A part left off keeps its number on balloons already placed, and gets no new balloon.

## Revision tags and Issue revision

These work on a part's drawing too.

1. {{ui:Revision tag}}: click where a change is. The tag is a triangle with the revision's letter. While the revision table's last row is not issued, a new tag belongs to it; otherwise it waits for the next revision and is drawn with a broken line. In the panel you can tie a tag to any row.
2. {{ui:Issue revision}}: give the letter, what changed, the date and who. PartCraft writes the row (or completes the one you started), ties the waiting tags to it, marks it issued, and lets the title block show that revision. {{ui:Issue and save PDF}} also saves the drawing with the letter in the file's name.

A tag follows its row: change the row's letter and the tag changes. If you delete the row, the tag shows **?**. An issued row has a lock mark; you can still correct its words. Issuing is not a signature or an approval workflow, and PartCraft does not keep a copy of the drawing as it was: keep the PDF.

## Columns of the revision table

In the lab. Under the list of revisions, on a part's drawing or an assembly drawing, open {{ui:Columns}}. There is a line for each column:

- the tick shows or leaves out the column (the revision letter is always shown);
- the first box is your own heading, up to 24 characters; empty means the usual word, in the drawing's language;
- the second box is the width in mm, from 4 to 120; empty means the usual width, and the description takes what is left, at least 20 mm;
- the arrows change the order.

The table is as wide as its columns need. When the typed widths do not fit the sheet, the description column gives way first and the panel says so. {{ui:Reset columns}} brings the usual table back. A drawing template keeps the columns with the drawing's look. A file with its own columns is opened only by this PartCraft or a newer one.

## Show other states in a view

Select a view and tick a saved state under {{ui:Also show these saved states in phantom lines}}. Every part that sits elsewhere in that state is drawn again, in thin long-dash two-short-dash lines over the view: a lid shut, and open in phantom. Parts that did not move are not drawn twice. Nothing in the assembly changes: the state is only looked at, and the tick is one step of Undo.

- Only the outline and sharp edges of each moved part are drawn, from its facets, with no hidden lines taken out among them. Section, exploded isometric and flat views take none.
- The view keeps its place; its frame grows (evenly) so the phantom parts fit.
- Save a state again and the drawing follows. Delete a state and it drops out of the views, and the status line says so.
- Phantom lines go to the PDF, SVG and DXF like other phantom lines (DWG not checked in the lab). No dimensions are made to them.

## Print

{{key:Mod+P}} or {{ui:Print}} in the toolbar opens the print window on the assembly drawing's PDF: see [Print the drawing](topic:drawing-pdf#print-the-drawing).

{{ui:PDF}} saves one page for each sheet. {{ui:Drawing (PDF)}} in the assembly's export menu opens the sheet and saves the same PDF. {{ui:SVG}}, {{ui:DXF}} and {{ui:DWG}} save the sheet with its balloons and parts list: see [Other formats](topic:drawing-pdf).

## Limits

- No hole callouts, center marks, center lines, bolt circles, ordinate dimensions, hole table, flat pattern or Check drawing on an assembly drawing.
- A large assembly takes longer to open as a drawing: every view is worked out from all the facets.
- An assembly saved with a drawing needs this PartCraft or newer to open. The same goes for a drawing file with dimensions on the parts.

The **Favorites** list of the Drawing tools (see Notes, symbols and pictures on a drawing) is the same on an assembly drawing: notes and leader notes can be kept and placed again there.
