---
title: Assembly drawings, balloons, parts list and revisions
summary: Draw an assembly with several views, place balloons by hand or automatically, reorder, renumber and edit the parts list, tie revision tags to the revision table and issue a revision.
section: tasks
order: 143
keywords: assembly drawing, balloon, balloons, auto balloon, item number, parts list, bill of materials, renumber, edit parts list, exploded view, revision, revision tag, revision table, issue revision, drawing sheet of an assembly
---

In an assembly choose {{ui:Drawing sheet}} (in the toolbar, or in the **Bill of materials** panel). The first time, PartCraft makes a drawing with the front, top, right and isometric views and the parts list. It is saved in the assembly file with {{ui:Save}}. {{ui:Back}} returns to the assembly. Making and changing the drawing are steps of the assembly's {{ui:Undo}}.

The views are made from the parts' facets (the mesh kernel), so round edges are drawn as short straight lines. Nothing on an assembly drawing is exact.

## Views

Use the same tools as on a part's drawing: add standard views, more sheets, detail, auxiliary, section, broken-out and break views, drag views and set their scales ([Make a drawing](topic:drawing-pdf)). A section cuts every part and hatches them all the same way. If the assembly has an exploded view, **Isometric view shows** lets the isometric view show it, with chain lines from where each part sits. The views follow the assembly: move a part, and the drawing is drawn again.

Notes, tables, hatching, pictures, symbols and free lines work as on a part: [Notes, tables, hatching, pictures and symbols](topic:drawing-notes).

## Balloons

- {{ui:Auto balloons}}: one balloon for each parts list row that has none yet, on the view you selected (else the isometric view). Balloons already on the drawing are not moved. A part that cannot be seen in that view is named in the status line.
- {{ui:On a line:}} Above, Below, Left or Right of the view puts the new balloons on a new alignment line, evenly spaced, in the order of their parts. Add a balloon to that line later and all of them are respaced. See the help topic: Alignment lines (in the notes and symbols topic).
- {{ui:Place a balloon}}: click a part on a view, then click where the balloon goes.
- Drag a balloon to move it. It keeps its place: it stays the same distance from the point it points at when you move the view or the part.
- A balloon shows its part's item number from the parts list.
- If its part is removed from the assembly, the balloon stays, shows **?** and is outlined in red. Select it and choose {{ui:Point at another part}}, or delete it.

Balloons go on standard, isometric, auxiliary and detail views, not on sections. A balloon points at a place on one part; it does not check afterwards that the place is still visible.

## The parts list

One row for each part, with its quantity. In the right panel:

- The arrows move a row up or down. Its number stays with it.
- {{ui:Renumber in this order}} numbers the rows 1, 2, 3 from the top. Type a number to give a row that number; the row that had it takes the old one.
- A part added later takes the next free number. A removed part's number is not given to another part until you renumber.
- {{ui:Edit table}} types over the part number, name, description, material, quantity or mass of a row. What you type is kept on the drawing only: the parts are not changed. {{ui:From the model}} puts the parts' own values back. A quantity you typed no longer follows the assembly.
- {{ui:Add row}} adds a row of your own (grease, a label). Tick the columns to show.
- {{ui:Save CSV}} saves the list as it is on the drawing.

The table stands above the title block and grows upward; drag it to move it. If it does not fit, the last row says how many rows are not shown. It lists parts, not sub-assembly lines, and it is not split over sheets.

## Revision tags and Issue revision

These work on a part's drawing too.

1. {{ui:Revision tag}}: click where a change is. The tag is a triangle with the revision's letter. While the revision table's last row is not issued, a new tag belongs to it; otherwise it waits for the next revision and is drawn with a broken line. In the panel you can tie a tag to any row.
2. {{ui:Issue revision}}: give the letter, what changed, the date and who. PartCraft writes the row (or completes the one you started), ties the waiting tags to it, marks it issued, and lets the title block show that revision. {{ui:Issue and save PDF}} also saves the drawing with the letter in the file's name.

A tag follows its row: change the row's letter and the tag changes. If you delete the row, the tag shows **?**. An issued row has a lock mark; you can still correct its words. Issuing is not a signature or an approval workflow, and PartCraft does not keep a copy of the drawing as it was: keep the PDF.

## Print

{{ui:PDF}} saves one page for each sheet. {{ui:Drawing (PDF)}} in the assembly's export menu opens the sheet and saves the same PDF.

## Limits

- No dimensions, hole table, flat pattern or Check drawing on an assembly drawing.
- DWG and DXF export of the assembly drawing are not built. The assembly STEP needs an exact kernel.
- A large assembly takes longer to open as a drawing: every view is worked out from all the facets.
- An assembly saved with a drawing needs this PartCraft or newer to open.
