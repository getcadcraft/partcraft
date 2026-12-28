---
title: Braille on a part
summary: Type a room name or number and get it as raised braille dots at the usual size and spacing on a flat face, with an optional backing plate.
section: tasks
order: 68
keywords: braille, BRF, BRL, ASCII braille, braille file, contracted braille, grade 2, UEB, paste braille, Unicode braille patterns, raised dots, tactile, sign, room number, label, blind, low vision, accessible sign, dots, backing plate, uncontracted braille, grade 1
---

**Braille** is a feature in the history, like Emboss. You click a flat face, type the text, and PartCraft raises it from the face as braille dots. It writes **uncontracted braille** in English; with an add-on it also writes [contracted braille](topic:braille#contracted-braille). In the lab build only.

## Worked example: a room sign

1. Make a plate 80 by 30 by 3 mm.
2. Click the top of the plate where the middle of the text should go, then choose {{ui:Braille on a face…}} (Features, More).
3. In **Text** type `Room 12` and press {{key:Ctrl+Enter}} or click outside the box. The panel lists the cells it makes (capital, r, o, o, m, space, number, 1, 2) and the size of the text block: 52 by 6.5 mm.
4. Press {{key:Enter}} in the box for a second line and type more. The second line sits 10 mm below the first.
5. Tick {{ui:Backing plate}}. A raised plate with round corners goes under the cells, with the dots on top of it. Its margin and height are boxes you type in.
6. Export an STL or 3MF file: the dots are part of the solid.

## What is written

- The letters a to z. A capital letter gets the capital sign (dot 6) before it.
- The digits. The number sign (dots 3 4 5 6) goes once before a run of digits.
- A letter from a to j straight after digits gets the letter sign (dots 5 6), so that it is not read as a digit.
- Comma, semicolon, colon, period, exclamation mark, question mark, apostrophe, hyphen, and the space.
- A period or a comma between two digits keeps the number going. This is the simple form: check numbers with a decimal point with a braille reader.
- Braille characters that you paste or type, with dots 1 to 6, are built as they are (see below).
- Any other character (an accented letter, a bracket, a slash) is named in the panel and nothing is built.
- {{ui:Open a file…}} fills **Text** from a plain `.txt` file.
- Braille that a translation program has already made goes in as [ASCII braille](topic:braille#braille-that-is-already-translated-brf).

## Paste braille characters

You can paste braille characters (the Unicode braille patterns, like `⠓⠊`) into **Text**, alone or mixed with ordinary text. Use this when a translation tool or a braille reader gave you the exact cells.

- Each character is built with exactly its dots. The panel names it by its dot numbers, for example "dots 1-2-5".
- No capital, number or letter sign is ever added before a braille character. If the cells need one, include it.
- A braille character ends a number: a digit after it gets a new number sign, and a letter from a to j after it gets no letter sign.
- The blank braille character is a space.
- Characters with dot 7 or dot 8 are named in the panel and nothing is built.

## Contracted braille

**Contracted braille** (Unified English Braille, Grade 2) writes common words and letter groups in fewer cells: "the knowledge of people" takes far fewer cells than letter by letter. It needs the **Contracted braille** add-on, which is off until you add it.

1. Choose {{ui:Settings}} › {{ui:Add-ons}} and switch on {{ui:Contracted braille}}.
2. Make or pick a braille feature. The panel now has a **Grade** list: choose {{ui:Contracted}}.
3. Type the text as ordinary English. The panel lists each cell by its dot numbers (for example 2346 for "the") with the number of cells.

Choose {{ui:Uncontracted}} to go back to one cell for every letter.

- The part keeps the cells. It opens and builds the same without the add-on; the panel then shows the text, read-only, with "Contracted (the add-on is needed to change the text)".
- A name in braces, like `{Room}`, cannot be used: its value could change without the text being translated again.
- Braille characters with dot 7 or 8, and characters the translator has no cell for, are refused and nothing changes.
- A check by eye is not a check by a reader. Have a braille reader proof a sign before it goes on a wall.
- The add-on carries the liblouis braille translation library and is offered under the GNU LGPL, version 2.1 or later.

## Braille that is already translated (BRF)

A translation program can save finished braille as **ASCII braille**, usually in a `.brf` or `.brl` file: each character of the file stands for one braille cell. PartCraft builds those cells as they are.

1. Make or pick a braille feature.
2. Choose {{ui:Open a file…}} and pick a `.brf`, `.brl` or `.txt` file. A `.brf` or `.brl` file sets {{ui:Grade}} to {{ui:ASCII braille (BRF)}}. You can also choose that grade yourself and type or paste the text.
3. A file with several pages gets a **Page** list. It starts at the first page, and only the page you choose is made.

- The table is North American ASCII braille. Small letters read the same as capitals.
- Nothing is translated or added: no number sign, no capital sign. A name in braces is not filled in, because braces are braille characters here.
- Each line of the text is one line of cells. Spaces at the end of a line are dropped, and empty lines stay empty.
- A form feed (the page break in the file) starts a new page. It cannot be typed in the box.
- A page takes at most 40 cells across and 25 lines. A larger page is refused. At the usual sizes a full page needs a face of about 240 by 250 mm, and it takes several seconds to build.
- A tab, an accented letter, a braille pattern character or any other character outside the table is refused, with its line. A file with bytes above 126 cannot be opened.
- Only six-dot braille is read. Eight-dot braille is not.

## Sizes

The starting sizes are the ones common for braille on signs and labels, in millimeters. You can type a size outside the usual range, for large teaching dots say: the dots are made as typed and the panel warns you. Dots that would run into each other are refused.

| Setting | Starts at | Usual range |
|---|---|---|
| Dot diameter (the base of the dome) | 1.5 | 1.4 to 1.6 |
| Dot height | 0.5 | 0.3 to 0.9 |
| Dot spacing (in one cell, center to center) | 2.5 | 2.3 to 2.6 |
| Cell spacing (one cell to the next) | 6 | 6 to 7.6 |
| Line spacing | 10 | 10 to 11.5 |
| Plate margin, Plate height | 3 and 0.6 | |

**Angle** turns the text on the face. **Placed on**, **Center across** and **Center along** say where the middle of the text block is. All sizes and the angle can be driven by an equation (see [Parameters](topic:parameters)).

A parameter or a property of the part written in braces, like `Room {Number}`, puts its value in the text; changing the value changes the dots.

## Refused, in words

- A character with no braille cell.
- Text wider or taller than the face: the message says how many cells across, or lines, fit.
- A block that runs off the face or over a hole, or a curved face.
- Building with Exact solids: braille is built by the standard solid kernel only.

## Good to know

- Not made: braille for other languages, mathematics or music braille, and braille on curved faces.
- Check a sign with a braille reader before you rely on it. PartCraft does not say that a sign meets a building rule or a standard.
- Small dots depend on your printer: print a test piece and feel it. We have not yet checked a printed part.
- Parts with braille need this version of PartCraft or a newer one to open. A part with ASCII braille needs the version that added it.
