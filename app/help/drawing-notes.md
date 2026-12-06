---
title: Notes, tables, hatching, pictures and symbols on a drawing
summary: Put notes and leader notes, tables, hatched areas, pictures, welding and surface texture symbols and free lines on a drawing sheet, then copy, paste, align and space them.
section: tasks
order: 142
keywords: note, text, leader note, annotation, annotate, table, formula, hatch, hatching, pattern, picture, image, logo, weld symbol, welding symbol, surface texture, surface finish, roughness, line, sketch on the sheet, rectangle, circle, copy symbols, paste, duplicate, align, space evenly, alignment line, guide line, balloon row, snap to a line
---

On the drawing sheet the {{ui:Annotate}} menu in the toolbar adds things to the sheet. Choose one, click on the sheet as the status line says, then set it in the right panel. Every change is one step of {{ui:Undo}}. It all works with the mesh kernel, and is printed in the PDF.

## On a view, or on the sheet

Something that belongs to a view moves with it when you drag the view, change its scale or move it to another sheet: leader notes, welding and surface texture symbols, a hatch made inside a view, and a free line started on a view. Notes, tables, pictures and anything started on empty paper stay where you put them. The panel says which it is. Deleting a view deletes what belongs to it. Deleting a sheet moves its things to sheet 1.

## Notes and leader notes

- {{ui:Note}}: click where it starts, then type in the panel. Set the text height, a width to wrap at, **Bold** and **Frame**.
- {{ui:Note with a leader}}: click what it points at on a view, then where the text goes. A leader put on a corner or an edge holds it: when the part changes the leader goes with it. If that edge is gone the note is outlined in red and {{ui:Check drawing}} lists it. The end can be an arrow, a dot or nothing.
- Text codes work as in CadCraft: `%%d` degrees, `%%c` diameter, `%%p` plus or minus, `\L` … `\l` underline, `\S1/2;` a stacked fraction, `\H0.7x;` a smaller height. Fonts, colors and italic codes are ignored: the sheet has one font, in black. Write a backslash as `\\`.

## Tables

{{ui:Table}}: click where its top left corner goes. Give the number of rows and columns and a title, or paste cells from a spreadsheet or a CSV file. Select the table and type in its cells in the panel. A cell that starts with `=` is a formula, for example `=SUM(A2:A4)`. Click in a cell, then add or delete a row or a column there, or set that column's width. The table code is CadCraft's. A drawing table keeps up to 1,500 cells.

## Hatching

- {{ui:Hatch an area}}: click inside a closed area made by a view's lines, or by free lines. Closed shapes inside it are left empty.
- {{ui:Hatch an outline}}: click the corners, then click the first corner or press {{key:Enter}}.

In the panel pick the pattern (CadCraft's patterns, in their metric sizes), the scale and the angle, and whether to draw the outline. A hatch keeps the outline it was made with: it moves and scales with its view, but it does not change when the part does. Section views hatch their cut faces themselves.

## Pictures

{{ui:Picture}}: choose a PNG, JPEG or WebP file, then click where its middle goes. Set its width in the panel. The drawing keeps a copy as a JPEG on white (transparency is lost), at most 1,600 pixels on the long side. The pictures of one drawing can take about 6 MB together.

## Welding and surface texture symbols

- {{ui:Welding symbol}}: click the joint on a view. In the panel choose the weld on the arrow side and on the other side (fillet, square, V or bevel groove, plug or slot, spot), each with a size and a length or pitch, then **Weld all around**, **Field weld** and a tail note. The symbol is drawn the way welding symbols are commonly drawn, with the arrow side below the reference line. It has **not been checked** against the text of ISO 2553 or AWS A2.4, and PartCraft does not check that a weld is possible or strong enough.
- {{ui:Finish}} (surface texture): besides the roughness figure, the process and a note, choose Ra or Rz, the lay of the surface pattern and a machining allowance.

Datum symbols and feature control frames are in [Make a drawing](topic:drawing-pdf).

## Text and symbols in a feature control frame

Select a feature control frame and its panel has **Before the tolerance**, **After the tolerance**, **Line above** and **Line below**, and for each datum a small Before and After field. Use them for things like 2X above a position frame, 0.1 / 25 in a flatness frame, or CZ after a profile tolerance. The text belongs to the frame: it moves, aligns, copies and saves with it, and the frame's box includes the line above and below.

- Limits: 12 characters in the tolerance cell, 6 in a datum cell, 40 in a line above or below. A symbol counts as one character.
- Symbols are written in braces: `{dia}`, `{sdia}`, `{square}`, `{proj}`, `{free}`, `{tangent}`, `{unequal}`, `{stat}`, `{cont}`, `{between}`. The **Insert a symbol** list puts the code where the cursor is in the field you last clicked. A symbol is drawn from lines (a circled P for `{proj}`), never as a letter of a font, so the PDF needs no symbol font.
- The cell grows to fit its text. Only letters, numbers and common punctuation the drawing font draws are accepted; PartCraft says so in plain words and leaves the frame unchanged when you type anything else.
- The symbols are drawn to the proportions of the lettering height, not traced from a standard figure, and the text is not checked against a standard.

Not built: composite frames with more than two rows. Not tried: frames wider than the sheet, drawings opened in other programs.

## Alignment lines

An alignment line keeps balloons, notes, leader notes, revision tags and symbols (datum, frame, surface finish, welding) in a straight row. It is drawn on screen as a thin dashed colored line and is never printed or exported.

- {{ui:Alignment line}} in the Annotate menu: click the two ends. Hold Shift on the second click to keep the line level or plumb.
- Drag a balloon, note or symbol to within a few millimeters of the line: it snaps on, by its reference point (the middle of a balloon or tag, the left middle of a note, the placement point of a symbol), and stays on the line. Drag it well away and it is free again; {{ui:Take off the line}} in its panel does the same.
- Drag the line, or one of its end handles, and everything on it moves with it. Move or scale a view and the balloons and notes on that view stay on the line, with their leaders still on their parts.
- {{ui:Spacing}}: Free keeps each thing at its own place along the line; Even shares them out between the two ends in the order they have, and respaces them when one is added or taken off.
- {{ui:Hide this line}} hides one line; {{ui:Show alignment lines}} on the sheet panel hides or shows them all. This changes the screen only: what sits on a hidden line stays there.
- Deleting a line leaves everything where it is. Copying a thing does not copy its place on the line.
- Not built: curved lines, dimensions on a line.

## Free lines

{{ui:Line}}, {{ui:Joined lines}}, {{ui:Rectangle}} and {{ui:Circle}} draw on the sheet. Choose thick, thin, dashed or chain lines, and arrowheads on a line. A line started on a view snaps to the view's lines. These are drawing lines only: they have no relations or dimensions and do not change the part.

## Copy, paste, align and space

- Click a thing to select it; {{key:Shift}}+click adds or takes away another. Drag one of them to move them all. The arrow keys nudge them 1 mm.
- {{key:Ctrl+C}}, {{key:Ctrl+X}}, {{key:Ctrl+V}} and {{key:Ctrl+D}} copy, cut, paste and duplicate every symbol (datum, frame, surface texture, welding symbol, revision tag) and everything added from this menu. The copy goes onto the open sheet, 6 mm over and down; {{key:Ctrl+Shift+V}} pastes in place. It also pastes into another part's drawing opened in the same tab, where a symbol goes to a view that is there.
- With two or more selected, the panel and the menu offer {{ui:Align left}}, right, top, bottom and both middles; with three or more, {{ui:Space across}} and {{ui:Space up and down}} make the gaps equal.
- {{key:Delete}} removes what is selected.

Dimensions and center marks are not copied: see [Dimension a drawing](topic:drawing-dimensions).

## Revision tags

See [Revision tags and Issue revision](topic:assembly-drawing). They work on a part's drawing too.

## Limits

- Not on the sheet: DWG or DXF export of these things (the sheet is exported as PDF; the variant pack's DWG does not carry them), text in another font or in italic, solid or gradient fills, and a hatch that follows the part.
- A part saved with any of these opens in an older PartCraft only without them or not at all: keep a copy if you go back.
