---
title: Notes, tables, hatching, pictures and symbols on a drawing
summary: Put notes and leader notes, tables, hatched areas, pictures, welding and surface texture symbols and free lines on a drawing sheet, then copy, paste, align and space them.
section: tasks
order: 142
keywords: note, text, leader note, annotation, annotate, table, formula, hatch, hatching, pattern, picture, image, logo, weld symbol, welding symbol, surface texture, surface finish, roughness, line, sketch on the sheet, rectangle, circle, copy symbols, paste, duplicate, align, space evenly, alignment line, guide line, balloon row, snap to a line, favorites, favourites, saved symbol, reuse a symbol, line color, color of hidden lines, visible edges, center lines, section hatching color, print in black, move table column, column width, row height, cell alignment, header row
---

On the drawing sheet the {{ui:Annotate}} menu in the toolbar adds things to the sheet. Choose one, click on the sheet as the status line says, then set it in the right panel. Every change is one step of {{ui:Undo}}. It all works with the mesh kernel, and is printed in the PDF.

## On a view, or on the sheet

Something that belongs to a view moves with it when you drag the view, change its scale or move it to another sheet: leader notes, welding and surface texture symbols, a hatch made inside a view, and a free line started on a view. Notes, tables, pictures and anything started on empty paper stay where you put them. The panel says which it is. Deleting a view deletes what belongs to it. Deleting a sheet moves its things to sheet 1.

## Notes and leader notes

- {{ui:Note}}: click where it starts, then type in the panel. Set the text height, a width to wrap at, **Bold**, **Italic** (in the lab; both together give bold italic) and **Frame**.
- {{ui:Note with a leader}}: click what it points at on a view, then where the text goes. A leader put on a corner or an edge holds it: when the part changes the leader goes with it. If that edge is gone the note is outlined in red and {{ui:Check drawing}} lists it. The end can be an arrow, an open arrow, a slash, a dot or nothing; a new leader note is {{ui:As the sheet}}, which follows the sheet's and then the drawing's {{ui:Leader ends}} (see [Dimension ends](topic:drawing-dimensions#dimension-ends)). Welding, surface texture and tolerance frame symbols have the same choice. A leader note, and a symbol on a part's drawing, has {{ui:Attach again}} in its panel (in the lab): click another corner, edge middle or round edge of its view and it holds that, with its text and offset kept. See [Dimensions](topic:drawing-dimensions).
- Text codes work as in CadCraft: `%%d` degrees, `%%c` diameter, `%%p` plus or minus, `\L` … `\l` underline, `\S1/2;` a stacked fraction, `\H0.7x;` a smaller height. The bold and italic of a font code change one word: `Plain \fArial|b0|i1;slanted\fArial|b0|i0; plain` slants the middle word only (in the lab). The rest of a font code and color codes are ignored: the sheet has one font. A whole note has one color (below). Write a backslash as `\\`.

## Codes for values

In the lab. A note, a note with a leader and a typed table cell can show values that follow the part. Type a code in braces, or pick it from {{ui:Insert a value}} under the note's text. The sheet, and the PDF, SVG, PNG, DXF and DWG made from it, show the value; the file keeps the code.

- The title block's values: `{title}`, `{drawn_by}`, `{date}`, `{scale}`, `{sheet}`, `{material}`, `{number}`, `{revision}`, `{company}`, `{checked_by}`, `{approved_by}`, `{size}`, `{mass}`, `{tolerance}`, `{finish}`.
- `{volume}` and `{area}` (the surface area) of the part's bodies, reference bodies left out, in the drawing's unit with the unit written: to 3 places in millimeters, 4 in inches, or the places set for another unit. They match Measure for the same bodies.
- `{prop:Name}`: the part's own [field](topic:part-properties), as the Properties panel shows it.
- `{param:name}`: a parameter's value; a length is in the drawing's unit.
- `{dia}` and `{sdia}` show the diameter and spherical diameter signs. The other symbol names of a feature control frame are not drawn in a note; they stay as typed.

A code that names nothing stays as typed, braces and all. The sheet shows new values the way the title block's mass does: they are worked out again when the drawing is shown or exported. On an assembly drawing only the title block's values and `{mass}` are filled; property, parameter, volume and area codes stay as typed. Dimension text takes no codes.

## Tables

{{ui:Table}}: click where its top left corner goes. Give the number of rows and columns and a title, or paste cells from a spreadsheet or a CSV file. Select the table and type in its cells in the panel. A cell that starts with `=` is a formula, for example `=SUM(A2:A4)`. Click in a cell, then add or delete a row or a column there, or set that column's width. The table code is CadCraft's. A drawing table keeps up to 1,500 cells.

On the drawing of a part with [configurations](topic:design-tables), **Table of** can also be **The part’s configurations**: the rows come from the part and the one the sheet shows is marked. The part's own properties can be ticked as columns after the parameters; they read the same in every row. On an assembly drawing the choice is **The placed parts and their configurations**: a row for each part placed, with its quantity and the configuration in use ([Assembly drawing](topic:assembly-drawing)).

**The table on a new drawing by itself.** In the right panel with nothing selected, tick {{ui:New drawings start with the configuration table}}, then make the drawing. The table is put on sheet 1 above the title block, in the same {{ui:Undo}} step as the drawing: a row for each configuration, the parameters that differ between configurations as columns, the one the sheet shows marked. A part with no configurations (or an assembly with no parts placed) gets no table and no message. An assembly drawing gets the table of the placed parts. Only a drawing made after the tick gets it; a drawing that exists is never given one, also when you apply a template. {{ui:Use as my default}} keeps the tick for new drawings in this browser, and a saved template carries it. A template saved without the tick leaves a drawing's own tick as it is. This is in the lab.

In the lab. More for the cell you clicked in:

- {{ui:Move column left}} and {{ui:Move column right}}: the column changes places with its neighbor, with its cells and width. Formulas follow the cells they name.
- A move is refused, and nothing changes, when it would split a merged cell, or when a formula adds up a range such as `A2:B2` whose columns would no longer stand side by side in the same order. Change the formula first, then move the column.
- **Height of this row (mm)**: a row is never lower than its text needs.
- **Alignment of this cell**: nine places from top left to bottom right. **As the table** goes back to the table's own.
- **Header row**: the row is drawn as a header (centered and bold). The title row is left as it is.

Each is one undo step. The sheet, the PDF and the SVG show the same.

## Hatching

- {{ui:Hatch an area}}: click inside a closed area made by a view's lines, or by free lines. Closed shapes inside it are left empty.
- {{ui:Hatch an outline}}: click the corners, then click the first corner or press {{key:Enter}}.

In the panel pick the pattern (CadCraft's patterns, in their metric sizes), the scale and the angle, and whether to draw the outline. In the lab, {{ui:Load a pattern file (.pat)…}} reads your own patterns (their sizes are taken in millimeters on the sheet; the scale applies); they are remembered in this browser and each hatch carries its pattern in the part file. A hatch keeps the outline it was made with: it moves and scales with its view, but it does not change when the part does. Section views hatch their cut faces themselves.

## Pictures

{{ui:Picture}}: choose a PNG, JPEG, WebP, BMP, GIF (first frame) or AVIF file (HEIC where your system reads it), then click where its middle goes. Set its width in the panel. The drawing keeps a copy as a JPEG on white (transparency is lost), at most 1,600 pixels on the long side. The pictures of one drawing can take about 6 MB together.

## Welding and surface texture symbols

- {{ui:Welding symbol}}: click the joint on a view. In the panel choose the weld on the arrow side and on the other side (fillet, square, V or bevel groove, plug or slot, spot), each with a size and a length or pitch, then **Weld all around**, **Field weld** and a tail note. It has **not been checked** against the text of ISO 2553 or AWS A2.4, and PartCraft does not check that a weld is possible or strong enough.
- {{ui:Finish}} (surface texture): besides the roughness figure, the process and a note, choose Ra or Rz, the lay of the surface pattern and a machining allowance.

Datum symbols and feature control frames are in [Make a drawing](topic:drawing-pdf).

### The welding symbol standard of a design

In the drawing settings, **Welding symbols** says how welding symbols are drawn: **As before**, **ISO** or **AWS**. It belongs to the design, not to one sheet: every drawing of the part (or of the assembly) draws its symbols the same way, the PDF, SVG, DXF and DWG too. The symbol's own panel says which one the design uses. One {{ui:Undo}} takes a change back.

- **As before** (nothing chosen): the arrow side below the reference line, the other side above, size and length written as you type them.
- **AWS**: the same places. The size of a fillet is its leg, written without a letter. An intermittent weld is written length-pitch (the pitch center to center) from the length and the pitch.
- **ISO**: a dashed line runs beside the reference line. The symbol standing on the reference line is the arrow side, the one on the dashed line the other side; {{ui:Dashed line}} puts it below or above. When both sides carry the same weld the dashed line is left out. A fillet size is written with its letter, a (throat) or z (leg). An intermittent weld is written number x length (spacing between the welds).

A pitch you typed into the length box of an older symbol stays as you typed it. A drawing template does not carry this setting, because it is the design's; the [design policy of a project folder](topic:settings#a-policy-for-a-project-folder) and the defaults for new designs do. These are the common forms of the two ways; they are not checked against the texts of the standards. An older PartCraft says a file with a chosen standard is newer instead of drawing it the old way.

## Text and symbols in a feature control frame

Select a feature control frame and its panel has **Before the tolerance**, **After the tolerance**, **Line above** and **Line below**, and for each datum a small Before and After field. Use them for things like 2X above a position frame, 0.1 / 25 in a flatness frame, or CZ after a profile tolerance. The text belongs to the frame: it moves, aligns, copies and saves with it, and the frame's box includes the line above and below.

- Limits: 12 characters in the tolerance cell, 6 in a datum cell, 40 in a line above or below. A symbol counts as one character.
- Symbols are written in braces: `{dia}`, `{sdia}`, `{square}`, `{proj}`, `{free}`, `{tangent}`, `{unequal}`, `{stat}`, `{cont}`, `{between}`. The **Insert a symbol** list puts the code where the cursor is in the field you last clicked. A symbol is drawn from lines (a circled P for `{proj}`), never as a letter of a font, so the PDF needs no symbol font.
- The cell grows to fit its text. Only letters, numbers and common punctuation the drawing font draws are accepted; PartCraft says so in plain words and leaves the frame unchanged when you type anything else.
- The symbols are drawn to the proportions of the lettering height, not traced from a standard figure, and the text is not checked against a standard.

Not built: composite frames with more than two rows. Not tried: frames wider than the sheet, drawings opened in other programs.

On a part's drawing a tolerance frame can hang on a dimension and move with it: see [Make a drawing](topic:drawing-pdf#frame-on-a-dimension).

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

{{ui:Line}}, {{ui:Joined lines}}, {{ui:Rectangle}} and {{ui:Circle}} draw on the sheet. Choose thick, thin, dashed or chain lines, and arrowheads on a line. A line started on a view snaps to the view's lines. These are drawing lines only: they have no relations and do not change the part. A shape drawn on a view takes dimensions (see [Dimensions to lines you draw](topic:drawing-dimensions)) and they follow it when it moves; a shape drawn on bare paper takes none.

## Copy, paste, align and space

- Click a thing to select it; {{key:Shift}}+click adds or takes away another. Drag one of them to move them all. The arrow keys nudge them 1 mm.
- {{key:Ctrl+C}}, {{key:Ctrl+X}}, {{key:Ctrl+V}} and {{key:Ctrl+D}} copy, cut, paste and duplicate every symbol (datum, frame, surface texture, welding symbol, revision tag) and everything added from this menu. The copy goes onto the open sheet, 6 mm over and down; {{key:Ctrl+Shift+V}} pastes in place. It also pastes into another part's drawing opened in the same tab, where a symbol goes to a view that is there.
- With two or more selected, the panel and the menu offer {{ui:Align left}}, right, top, bottom and both middles; with three or more, {{ui:Space across}} and {{ui:Space up and down}} make the gaps equal.
- {{key:Delete}} removes what is selected.

Dimensions and center marks are not copied: see [Dimension a drawing](topic:drawing-dimensions).

## Revision tags

See [Revision tags and Issue revision](topic:assembly-drawing). They work on a part's drawing too.

## Color for notes, dimensions and symbols

In the lab. Select one thing, or several with Shift, and choose a color at the top of the panel: black, red, blue, green, orange, gray or **Other color**. Notes, leader notes, tables, balloons, dimensions, datum, frame, finish and welding symbols, revision tags and free lines can have a color. The color is on screen, in the PDF and in the SVG. A DXF or DWG of the sheet holds the nearest of its numbered colors.

With nothing selected, **Colors for new things** sets what newly placed notes (and tables), dimensions, balloons and symbols (and revision tags and free lines) start with. What is already on the sheet keeps its color, and a pasted copy keeps the color it had.

**Print in black**, above Export PDF, saves the PDF, SVG, PNG, DXF and DWG all in black, the status stamp too, for a print in the shop. Pictures stay as they are, and the sheet on screen keeps its colors. The switch lasts while the drawing is open; it is not saved with it.

The border, the title block, the parts list and hatched areas you add are black.

## Color for model lines

With nothing selected, **Model line colors** in the Drawing panel sets a color for each kind of line on every sheet: **Visible edges**, **Hidden edges**, **Center lines and marks**, **Section lines and hatching** (the cutting-plane lines, their arrows and letters, and the hatch of cut faces) and **Tangent edges**. All are black until you choose. The colors are on screen and in the PDF, SVG, PNG, DXF and DWG; in DXF and DWG the color belongs to the layer of that kind, so another program can change it in one place. {{ui:Print in black}} turns them black too. A part file with line colors needs this version or later.

To color or hide one line of one view, use {{ui:Edit lines}} on the view (see the drawing topic, Hide or color single lines).

## From the part

Datum flags and tolerance frames put on the faces of the 3D part come onto a view in one step with {{ui:Add annotations}} in the view's panel, as ordinary symbols of the sheet. See [Datum flags and tolerance frames on the part](topic:tolerances-on-the-part).

## Favorites: keep a symbol and place it again

Select a surface finish, welding symbol, tolerance frame, datum, note or leader note and choose **Add to favorites** (also in the menu of a right-click on it). Give it a name (one is suggested from what it says, such as "Ra 1.6 machined"). It is kept with its settings, not its place, in the **Favorites** list of the Drawing tools, grouped by kind, each with a small picture.

- **Place it again:** click the favorite, then click on the drawing, the same as the tool of that kind. The new symbol has the favorite's settings. A note comes with the favorite's text.
- **Apply:** select an item of the same kind and choose **Apply** on a favorite: it takes the settings (a note keeps its own text; **Apply with text** gives the text too). One undo step.
- **Change** replaces a favorite with the selected item's settings. **Rename**, **Duplicate**, the arrows (or dragging a row) to put them in order, **Delete**, and the search box by name.
- The list is kept in this browser and is the same on every drawing, assembly drawings too. It is not shared with other browsers: use **Save favorites…** and **Load favorites…** (a small `.pcfav.json` file). Loading merges by name; if a favorite of the same name differs, you are asked whether to keep yours or replace it.
- The favorites a drawing's symbols were made from are also written into the part file. Opened on another computer, they show under **From this file**; **Keep** copies one into your list.

Not kept as favorites: dimension styles, tables, hatching, pictures, balloons, datum targets. A favorite keeps the words it was made with; it is not translated if you change the language.

## Limits

- Pictures are in the PDF and the SVG, not in a DXF or DWG of the sheet; the variant pack's DWG carries none of these things. A bold or italic word of a note or leader note is kept in the DXF and DWG (in the lab): it is written as paragraph text in a text style of its own (PartCraft Bold, PartCraft Italic or PartCraft Bold Italic), which a program that reads the font codes shows in that face. Headings the sheet makes itself (title block, table heads, view letters) are written upright and regular there. In the PDF and SVG, italic words are selectable text in the slanted face. Not on the sheet: text in another font, solid or gradient fills, and a hatch that follows the part.
- A part saved with any of these opens in an older PartCraft only without them or not at all: keep a copy if you go back.
