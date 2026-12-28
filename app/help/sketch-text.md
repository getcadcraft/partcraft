---
title: Text in a sketch
summary: Put words in a sketch, pick the font, size and style, then Extrude or Cut the letters like any other profile. The text stays editable as text and is saved in the file.
section: tasks
order: 17
keywords: text color, color of a text, colored text, red letters, font file, otf, ttf, open a font, script joined letters, slab, handwriting, display font, variable font, computer fonts, system fonts, installed fonts, local fonts, font list, rounded, condensed, stencil font, script font, missing font, kerning, letter spacing, tracking, tabular figures, equal-width figures, text, lettering, font, letters, engrave, emboss, label, name plate, nameplate, bold, italic, serif, monospaced, text tool, cut text, extrude text, type, outline, hole in letters, alignment, angle
---

The {{ui:Text}} tool is under {{ui:More}} at the end of the sketch tools. It turns words into **closed outlines**: every letter is a loop, and the inside of an o, a, e or B is a hole in the loop around it. {{ui:Extrude}}, {{ui:Cut}}, {{ui:Revolve}} and the other features use those loops exactly like a rectangle or a circle you drew yourself.

## Add a text

1. Open a sketch and choose {{ui:Text}} under {{ui:More}}.
2. Click where the text starts. A text called "Text" appears, selected.
3. Change it in the panel on the right: the words, the font, bold, italic, the letter height, where it sits, its angle and its alignment.
4. Close the sketch and {{ui:Extrude}} it (or {{ui:Cut}} it into a body). Several letters, words and lines in one sketch become one profile.

Each change is one undo step.

## What the settings mean

| Setting | What it does |
|---|---|
| Words | Any text. A new line (Enter) starts a second line below the first. Tabs count as four spaces. |
| Font | One of the fonts that come with the app, a font on this computer, or a font file from your disk: see Choose a font below. |
| Bold, Italic | The font's own bold and italic faces: nothing is slanted or thickened by the program. A box is off where the font has no such face. |
| Letter height | The height of a capital letter, in millimeters. Letters that reach above or below (b, g, round letters) are a little taller or lower. |
| Anchor x, y | The point the text hangs from: where the first line's baseline starts (left), is centered (center) or ends (right). |
| Angle | Degrees, counterclockwise about the anchor. |
| Align | Whether the anchor is at the start, the middle or the end of each line. |
| Kerning | Sets pairs of letters the way the font means them (AV, To, a comma after r) by reading the font's own kerning pairs. On for a new text. |
| Letter spacing | Adds (or, below zero, takes) an amount between all letters, in percent of the letter height: from -20 to 200. |
| Equal-width figures | Gives every digit the width of the widest digit and centers it, so numbers in a column or on a dial line up. |

Drag the letters with {{ui:Select}} to move the text; or type the anchor. Delete removes the whole text. Copy, cut and paste carry it with the rest of the sketch.

## Choose a font

Choose the button beside {{ui:Font}} to open the list. Each row writes your own words in that font, with the font's name beside them, so you can compare the lettering before you emboss or cut it. The box at the top searches the names.

- The rows follow the box with the words while you type, and the list stays open. Words you have typed but not applied are applied when the list closes.
- While the list is open, moving the pointer or the arrow keys over a font draws the selected text in that font in the view after a short pause. Nothing is written: no undo step, and the part is not marked changed.
- Escape or a click outside puts the text back as it was; choosing a font (Enter or a click) keeps it as one undo step. Typing in the words box clears the picture shown until you move to a row again. A font that cannot be drawn is named once in the status line.
- Only the first 24 characters are shown, on one line.
- With no words in the box, each row shows the font's name in its own font.
- Not tested: right-to-left scripts in the list.

| Comes with PartCraft | Styles |
|---|---|
| Sans-serif (Liberation Sans), serif (Liberation Serif), monospaced (Liberation Mono) | Regular, bold, italic, bold italic |
| Condensed (Barlow Condensed), narrow letters for a long name in a short space | Regular, bold, italic, bold italic |
| Stencil (Stardos Stencil), letters already made with bridges | Regular, bold |
| Rounded (Varela Round) | Regular |
| Script (Courgette), a flowing handwritten look | Regular |
| Sans-serif, open (Source Sans 3); Serif, book (Source Serif 4) | Regular, bold, italic, bold italic |
| Sans-serif, round (Poppins); Serif, print (PT Serif); Slab serif (Arvo) | Regular, bold, italic, bold italic |
| Handwriting, marker (Kalam) | Regular, bold |
| Heavy slab (Alfa Slab One), Tall capitals (Bebas Neue), Display, rounded (Righteous) | Regular |
| Handwriting, neat (Patrick Hand) | Regular |
| Script, joined (Pacifico), letters that run into each other | Regular |
| Script, formal (Great Vibes) | Regular |

### Joined lettering

In Script, joined, neighboring letters overlap, and PartCraft merges them into one outline, so a word such as "hello" embosses or cuts as one connected shape. A space starts a new shape, and the dot of an i or j stays its own piece. Letter spacing above zero can pull the letters apart, and so can turning Kerning on or off in some fonts: check the outline before you make it.

## Use a font file

Choose {{ui:Use a font file…}} under the font list and pick a .ttf or .otf file from your disk. It works in every browser and needs no permission.

- TrueType outlines and PostScript (CFF) outlines, the usual kind of .otf, are both read.
- The part keeps a copy of the file, so the text can be changed again on another computer or after the file is gone. PartCraft sends it nowhere, but anyone you give the part to gets the font too: check that its license allows that.
- A file is one style, so Bold and Italic are off. Pick the bold or italic file of the family instead.
- A file picked once is listed in the font list under {{ui:Font files in this part}}, for another text in the same part.
- One file may be up to 5 MB, and the files in one part 15 MB together. Only the files a text uses are saved.
- Variable fonts and CFF2 fonts are refused with the reason, as are font collections (.ttc) and web fonts (.woff, .woff2).
- Kerning reads the font's older kerning table only; many .otf fonts keep their pairs elsewhere, and the panel then says there are none.

### Fonts on this computer

Choose {{ui:Show the fonts on this computer…}} at the foot of the list. The browser asks once for permission; the installed fonts are then listed under {{ui:This computer}}.

- This works in browsers that can share the list, such as Chrome and Edge on a desktop computer. Firefox and Safari do not offer it, and neither does Studio on a Mac or on Linux: there, use a font file.
- TrueType and PostScript (CFF) outlines are read. A font of another kind, such as a CFF2 or bitmap font, is refused by name and the text stays as it was.
- For a computer font the part stores the letters as outlines and the font's name, never the font itself (a file you choose with Use a font file is kept). Check that the font's license lets you use its letters in what you make.
- **A missing font.** Open the part on a computer without that font and a message names it. The saved letters are shown unchanged. When you next change the words, size, style or spacing, the text is set in the bundled font that stood there before (Sans-serif unless you had picked another), and the status line says so; Undo brings the old letters back.
- Before you have allowed this computer's fonts, a change to such a text asks you to allow them first.
- If you refuse the permission, changed text is set in the bundled font.

## Single line: text for engraving

Choose {{ui:Single line}} at the end of the font list to write each letter with single strokes instead of an outline. An engraving cutter or a laser then draws the letter once, down its middle.

- The strokes are built into the app: there is no font file to load, and the file opens the same everywhere.
- Letter height, letter spacing, alignment, angle, several lines and {{ui:Text along a curve}} work as for other fonts. Bold, italic, kerning, equal-width figures and stencil do not apply.
- The letters have printable English characters, the degree, plus-minus and diameter signs, and the common accented letters (drawn without the accent). Any other character is drawn as a box, and the panel says how many there are.
- The strokes have no area, so {{ui:Extrude}}, {{ui:Cut}} and {{ui:Revolve}} do not use them; a sketch with nothing else to build from says so. In a sketch that also has closed shapes, those are built and the words are left as lines.
- In **Manufacture** pick the sketch in a {{ui:Contour}}: see [Engrave lines and lettering](topic:manufacture#engrave-lines-and-lettering). In [Laser cutting](topic:laser-cutting) they are open lines to cut or engrave.
- DXF and SVG files of the sketch hold them as open lines.

## Kerning, letter spacing and equal-width figures

These three settings are kept with the text, take part in undo, and work for engraved, stencil and extruded text alike. Changing one sets the letters again; the size and the place stay, and it is one undo step.

- **Kerning** closes or opens a pair like AV or To. The monospaced font has no kerning pairs, so the tick changes nothing there and the panel says so. A text made before this version keeps its plain spacing until you tick Kerning.
- **Letter spacing** is added after each letter except the last one of a line. A spacing that would make two neighboring letters cross (a very large negative number, or round letters) is refused and the text stays as it was.
- **Equal-width figures**: Liberation Sans, Serif and Mono already have digits of one width, so the tick changes nothing for them; it matters for fonts with narrower figures. No kerning is applied between two digits then.
- A file with any of the three needs this version or a later one: an older version refuses it instead of opening it with different spacing.

## Stencils: keep the middles of letters

Cut a name right through a plate and the middles of o, a, b, d, e, 8 fall out. Tick **Stencil bridges** on the text and each inside gets a small bar that joins it to the plate; the plate stays in one piece. Extrude, Cut, Emboss, the sketch drawing and the DXF and laser outline all use the bridged outlines.

| Setting | What it does |
|---|---|
| Bridge width | How wide each bar is, in millimeters. A bar wider than the inside is refused: that letter stays as it is. |
| Bridges per inside | One (put where the stroke is thinnest, on the better side) or Two (one on each side where both fit; an inside that has room on one side only gets one). |
| Bridge direction | Degrees, in the text's own frame: 0 runs the bars up and down, 90 sideways. |
| Bridge height | Empty: the bar is as tall as the plate. A number: in a Cut, the letters are cut through and the bars are cut away from the sketch side down to leave them that tall at the far side, so from the front the letters look whole. |

A line under the settings says how many insides were bridged and how many were left as they are (an inside that sits in another inside's island, or where no bar fits). Letters with no inside (i, j, l, 1) have nothing to bridge; the dot of an i is cut as a hole.

- Bridge height works in a Cut with a depth or Through all. Part built with Exact Solids that uses a bridge height is built by the mesh kernel instead, and says so.
- In an Emboss cut on a curved face the bars are full depth only.
- Not tested: stencil bridges on the script fonts and on computer fonts, text on a curved face with a bridge height, a printed or cut sample.

## Text along a curve

Letters can stand along a line, an arc, a circle or a spline of the same sketch, for a name around a badge or a label on a curved edge.

1. Draw the curve, add the text, and with the text selected click {{ui:Along a curve}}.
2. Click the curve. The letters stand along it, on the outer side of an arc or a circle.

### A path of several curves

A click takes the whole chain the curve belongs to: lines, arcs and splines joined end to end, up to where three meet. The text runs over all of them, and a closed chain such as a rounded rectangle is gone round from the middle of its top. The chain under the pointer is lit while you pick.

To choose the curves yourself, click {{ui:Pick the path again}} (or {{ui:Along a curve}}), then Shift+click: a curve that joins an end of the path is added, and the curve at an end is taken off. Esc ends.

If a curve of the path is deleted, or two neighbors no longer meet (a trim can do that), the text keeps the curves that still hang together and holds on to the one it starts on where it can. The panel says so.

| Setting | What it does |
|---|---|
| {{ui:Start at}} | {{ui:Start}}, {{ui:Middle}} or {{ui:End}} of the curve. A full circle is measured from 12 o'clock. |
| {{ui:Other side (the inner side of an arc)}} | Puts the letters on the other side, reading the other way round, so they are never mirrored. |
| {{ui:Across the curve}} | {{ui:Above}}: the letters stand on the curve. {{ui:Centered}}: the curve runs through them. {{ui:Below}}: they hang under it. |
| {{ui:Offset (mm)}} | Lifts the baseline off the curve. |
| {{ui:Upright letters}} | The letters are not turned along the curve. {{ui:Other side (the inner side of an arc)}} then only says on which side they stand; they still read the same way. {{ui:Across the curve}} {{ui:Centered}} puts the middle of each letter on the path. |
| {{ui:Shrink to fit}} | A text longer than the path is drawn smaller so that all of it fits, and the panel says at what percent. It is never drawn larger than its letter height, and the typed height stays as it is. |

- Each letter is placed by its middle and turned to the curve there; kerning and letter spacing are measured along the curve.
- The curve is not changed. Move or reshape it and the text follows. Extrude, Cut, DXF and SVG use the letters as they stand.
- To extrude the letters alone, make the curve a construction line; an ordinary open curve stops Extrude.
- Letters that do not fit on the curve are left off, and the panel says how many, unless {{ui:Shrink to fit}} is on.
- A letter at a sharp corner takes the direction of the piece its middle is on. Upright letters can overlap where the path runs steeply up or down: they are spaced along the path.
- Stencil bridges shrink with the letters.
- On the inner side of a tight curve letters run into each other. The panel says when the curve's radius is under the letter height; use a smaller size or the outer side.
- {{ui:Off the curve}}, or deleting the curve, leaves plain straight text where the first letter stood.
- The X, Y, angle and alignment boxes are off while the text is on a curve, and dragging the letters does not move them: move the curve.
- A text in a sketch block copy is shown straight.

## Words and font from a parameter

The words and the font of a text can follow a parameter. With the text selected, pick a word or choice parameter under **Words follow**, or a choice of fonts under **Font follows**. The letters are made again whenever the parameter changes. See [Drive a part with parameters](topic:parameters), Words and choices.

## A color for one text

This is in the lab.

A text is drawn in its sketch's color. To make one stand out, give it a color of its own: click the text in the open sketch, and under {{ui:Color}} in the panel click one of the eight colors or choose {{ui:Other…}}. With several texts picked, the color goes to all of them in one step. {{ui:As the sketch}} takes it away again, and {{ui:Undo}} steps back.

- In the open sketch the letters show their color while they are not picked and not under the pointer; those keep their usual colors.
- In the 3D view the text's color replaces the sketch's for that text; a selected sketch is drawn in the selection color as before.
- Text along a curve and text in a sketch block keep the color; copy and paste takes it along. Sketch patterns and mirrors do not take text, so there is nothing for them to carry, and curves made from a letter have no color of their own.
- In a part script the text line takes `color d93a3a` (six hex digits, without the #): see [Scripts and the command line](topic:scripts-and-cli).
- The color is for the screen only: drawings, DXF, SVG, STEP and other exported files do not carry it, and Extrude, Emboss and Engrave are not changed by it. It is saved in the part; an earlier version of PartCraft opens the part without it, and drops it if you save there.

## Good to know

- The letters are made into outlines when you type, so the part opens the same everywhere without the font. The fonts shipped with the app are free ones (SIL Open Font License), so there is nothing to install for them and no license to worry about for what you make with them.
- Where strokes or joined letters of the newer and the computer's fonts overlap, they are merged into one outline.
- Not tested: right-to-left scripts, scripts that need letters reshaped to join (Arabic and others), very large fonts (such as large Chinese, Japanese or Korean .otf files), and {{ui:Use a font file…}} on a touch screen or in Studio on a Mac or on Linux.
- Curves in the letters are made of short straight pieces, fine enough that a 10 mm capital is within about 0.01 mm of the true curve. With the Exact Solids add-on the letters are therefore flat-sided pieces too, not true curved surfaces.
- A character the font has no shape for (a rare symbol, most non-Latin scripts) is skipped. Latin letters with accents, digits and common punctuation work. Left-to-right text only.
- In the three Liberation fonts, letters that overlap each other (a very tight italic) can cancel where they cross; space them or use one more space. Negative letter spacing refuses a crossing for you.
- To raise or sink the letters out of a face, or wrap them round a cylinder or a cone, use {{ui:Emboss}}: [Emboss and engrave](topic:emboss).
- Text has no relations or dimensions: place it with the anchor and the angle.
- CraftScript does not carry text yet; the part script (.pcscript) does.
- A file whose text uses a computer font, a font file or one of the fonts other than the three Liberation ones needs a version of PartCraft that has that font, and an older version refuses it.
- A file with text needs this version or a later one: an older version refuses the file instead of opening it without the letters. A file with {{ui:Single line}} text needs a version that has that lettering.
