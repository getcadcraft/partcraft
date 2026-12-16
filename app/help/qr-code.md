---
title: QR code on a part
summary: Put a scannable code for a link or a serial number on a flat face, raised or cut, and be told when its squares are too small to print.
section: tasks
order: 68
keywords: qr code, qr, scan, scannable, link on a part, serial number, barcode, 2d code, manual link, label, asset tag, raised code, engraved code, quiet border
---

A **QR code** is a feature in the history, like Emboss. You click a flat face, type the text, and PartCraft raises the dark squares out of the face or cuts them into it. In the lab build only.

## Worked example: a link on a plate

1. Make a plate 40 by 40 by 3 mm.
2. Click the top of the plate where the middle of the code should go, then choose {{ui:QR code on a face…}} (Features, More).
3. In **Text or link** type the address, for example https://getcadcraft.com. The size is 25 mm and the depth 0.6 mm to start with. The panel says each square is 1 mm: 25 squares a side, version 2.
4. Set the size to 8 mm. The feature is refused: the squares would be 0.32 mm, and the least is 0.8 mm (2 lines of a 0.4 mm line). The message names the smallest size that works.
5. Set the size back to 25 and **Squares** to Cut. The squares are now sunk 0.6 mm. Change the text: the code changes. {{ui:Undo}} takes back one change at a time.

## Settings

| Setting | What it does |
|---|---|
| Text or link | What a scanner reads. May name a parameter or a property of the part in braces (see below). Up to what fits in a version 10 code: from 119 bytes (H) to 271 bytes (L) |
| Error correction | L, M, Q or H: how much of the code may be scratched and still read. A higher level needs more squares, so each is smaller |
| Squares | Raised (the dark squares stand up) or Cut (they are sunk) |
| Size | The side of the whole square |
| Depth | How far the squares stand out or sink in |
| Placed on, Center across, Center along | The face or plane, and where the middle of the code is on it |
| Angle | Turns the code on the face, counter-clockwise as you look at it |
| Blank border inside the size | Keeps 4 blank squares all round inside the size, so each square gets smaller |
| Printer line width | The width of one printed line, 0.4 mm to start with |
| Least lines per square | 2 to start with. A square narrower than line width times this is refused |

Size, depth and angle can be driven by an equation (see [Parameters](topic:parameters)).

## A serial number or a value in the code

Write the name of a parameter or of a property of the part in braces inside the text, for example `https://example.com/part/{Serial}`. Make a text property called Serial in **Properties of the part** and type its value: the code holds the link with the value in place, the panel shows what the code reads, and changing the value changes the code. A parameter's value is written as a plain number. A name with no value is refused in words. Use a text property for numbers that start with zeros.

## Refused, in words

- Squares too small to print.
- Text too long for a version 10 code.
- A curved face, or a square that runs off the flat face or over a hole.
- A cut as deep as the wall under the code, or deeper.
- A part with no solid yet.
- Building with Exact solids: the code is built by the standard solid kernel only.

## Good to know

- The view draws the squares dark so you can check the code on screen. The part itself has one color, and exported files carry no color for the squares.
- A scanner wants blank space round the code. Without the blank border setting, leave 4 squares of plain face on every side; the panel tells you when there is less.
- Printed in one color, the code is read only by the shadows of its squares. Changing filament color at the height of the squares reads far better. Scan a test print before you rely on it.
- Scanning a printed part with a phone has not been checked by us yet.
- Parts with a QR code need this version of PartCraft or a newer one to open.
