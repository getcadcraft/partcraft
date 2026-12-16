---
title: Open a standard part
summary: Start a part from a bolt, screw, nut, washer, pin, bearing or key sized from its standard, or a rivet nut in our own typical sizes, with every size of the table as a configuration.
section: tasks
order: 107
keywords: rivet nut, rivnut, modeled thread, modelled thread, printable thread, 3D print nut, 3D print bolt, clearance, standard part, standard parts, bolt, screw, hex, nut, washer, pin, dowel, bearing, ball bearing, key, parallel key, fastener, iso 4017, iso 4014, iso 4032, iso 7089, iso 2338, iso 15, din 6885, asme, template, library
---

PartCraft opens common mechanical parts ready made: the dimensions come from the standards' tables, and every size in the table is a configuration you can switch to.

## Open one

1. Click {{ui:Standard part}} in the File group.
2. In {{ui:Part}}, choose the kind, for example {{ui:Hex head screw (ISO 4017)}}.
3. In {{ui:Size}}, choose the size, for example `M10 × 40`.
4. Click {{ui:Open}}.

The part opens as a new, unsaved part. Save it to keep it ({{key:Mod+S}}).

| Part | Standard | Parameters |
|---|---|---|
| Hex head screw, hex bolt | ISO 4017, ISO 4014, ASME B18.2.1 (inch) | `d` thread size, `s` across flats, `k` head height, `l` length |
| Hex nut | ISO 4032, ASME B18.2.2 (inch) | `d`, `s`, `height` |
| Plain washer | ISO 7089 | `d1` inside, `d2` outside, `h` thickness |
| Parallel pin | ISO 2338 | `d`, `l` |
| Deep groove ball bearing | ISO 15 | `d` bore, `D` outside, `B` width |
| Parallel key | DIN 6885-1, form A | `b` width, `h` height, `l` length |
| Rivet nut, M3 to M10 | our typical sizes, not a standard: check the maker's sheet | `d` thread (bore), `D` flange, `k` flange height, `b` body diameter, `l` body length |

In an assembly, screws, bolts, washers, nuts and ball bearings opened this way remember how they mate and snap into place; {{ui:Fasten}} places a sized screw, washers and nut for a hole in one step. See [Fasten a hole, and parts that snap into place](topic:fasten-and-snap).

## A real thread, for printing

This is in the lab build. Hex screws, hex bolts and hex nuts, metric and inch, can be opened with a thread you can print. In the {{ui:Standard part}} window, tick **Modeled thread (for printing)**, then {{ui:Open}}. The window remembers the box and the clearance until you close the page.

| Setting | What it does |
|---|---|
| **Length** | Screws and bolts: the length to make, from the standard's list |
| **Clearance (mm)** | The gap given to each part, all round: a screw's thread is made this much smaller, a nut's this much larger. It starts at 0.1, PartCraft's own value and not a standard's. Check the fit on a test print and change it to suit your printer |

What you get:

- The thread of the table: ISO metric coarse, or Unified coarse (UNC) for the inch sizes.
- A nut with the thread over its whole height, and a lead-in at both ends of the bore.
- A screw (ISO 4017) threaded over the whole shank; a bolt (ISO 4014 or inch) over the standard's thread length from the tip. The tip has a lead-in.
- Each lead-in is 30° to the axis and about one pitch long, so a printed thread starts easily.
- A part named with **modeled thread** after it. It is one size, with no parameters or configurations: open the window again for another size. The weight shown is that of the solid as built.

The thread is in the solid, so STL and 3MF exports carry it. {{ui:Fasten}} has the same box (see [Fasten a hole](topic:fasten-and-snap)). An inch part with a modeled thread needs the lab build, or a later release, to open.

To print an M10 nut and screw that go together: open {{ui:Hex nut (ISO 4032)}} at `M10` with the box ticked and export it as STL or 3MF; then open {{ui:Hex head screw (ISO 4017)}} at `M10` with a length of 30, with the same clearance, and export that too. Print the pair and change the clearance if the fit is too tight or too loose.

Use it for parts you print. A modeled thread has tens of thousands of triangles, and many of them make a large assembly slow; leave the box unticked for a steel fastener you buy.

When you place a modeled nut on a modeled screw yourself, remember that both threads are spirals: they fit only when the nut is turned to its place along the screw. {{ui:Clash}} reports an overlap while they are out of step. Join them, then change the joint's angle in steps of about 20° until the check reports no overlap. {{ui:Fasten}} turns its own nut for you. A modeled screw has no plain round shank left, so a nut does not snap onto it: use {{ui:Fasten}} or a joint.

## Change the size

Each size is a configuration (see [Configurations and design tables](topic:design-tables)): open {{ui:Parameters}} and pick another one, or change a parameter, such as `l` for a longer screw, and save it as a configuration of your own.

## What is modeled

- Screws and bolts: the hexagon head and a plain shank. Nuts: the hexagon with a hole of the thread's nominal size. For a real thread, tick **Modeled thread (for printing)** (below).
- Pins: a plain cylinder; the end chamfers are left out.
- Bearings: the outside envelope only (a ring of the bore, the outside diameter and the width), which is what you need to place one.
- Keys: the round-ended key.
- Rivet nuts: a flat flange, a round body and a bore of the thread's size; the thread itself is not modeled. Each size and grip range is a configuration, for example `M5, grip 0.5 to 3.0`. The hole for one is the **Rivet nut** type of [Hole](topic:holes#rivet-nut).

The part's material is steel, so the mass panel shows its weight. The spur gear is a Gear feature with involute teeth (module, 20 teeth, a face width of 10 modules, one configuration per module): see [Gears and knurl](topic:gear-and-knurl).

## Type its code instead

{{ui:Part from a code}} makes the same parts from a line such as `ISO 4017 M8x30`, with the length you type and the code kept as the part number: see [Part from a code](topic:part-from-a-code).
