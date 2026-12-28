---
title: Open a standard part
summary: Start a part from a bolt, screw, nut, washer, pin, bearing or key sized from its standard, or a rivet nut in our own typical sizes, with every size of the table as a configuration.
section: tasks
order: 107
keywords: threaded rod, printed screw, printed nut, wing screw, thumb screw, socket head, countersunk, square nut, whitworth, UNC, UNF, fine thread, rivet nut, rivnut, modeled thread, modelled thread, printable thread, 3D print nut, 3D print bolt, clearance, standard part, standard parts, bolt, screw, hex, nut, washer, pin, dowel, bearing, ball bearing, key, parallel key, fastener, iso 4017, iso 4014, iso 4032, iso 7089, iso 2338, iso 15, din 6885, asme, template, library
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

## Round nut and hammer-head bolt

**Round nut** and **Hammer-head bolt** are PartCraft's own sizes, not a standard's, and are listed with the line "PartCraft's own sizes". They take their thread, height and lengths from the hex nut and hex screw of the same size, M5 to M12.

- **Round nut:** a ring with a thread inside. Its height is the hex nut's, and its **Outside diameter (mm)** starts at that nut's width across flats (13 mm for M8); type another, such as 20, to make the ring that wide. PartCraft refuses a diameter that leaves less than 1 mm of wall round the thread (for M8, under 10 mm) and says so in words.
- **Hammer-head bolt:** a rectangular head, no drive, and a round shank. The head sizes are starting values of our own, from the thread's size *d*: width 1.15 × *d* (so it passes the slot), length 2 × *d* and height 0.8 × *d*; an M5 head is 10 × 5.75 × 4 mm. They are not a standard's: check them against the slot of your own profile, and type **Head length**, **Head width** or **Head height** to change one (the others stay). The head lies across the slot lengthwise and locks when the bolt is turned a quarter. Print the bolt lying flat, so the layers run along the head.
- **Without a modeled thread** each is a parametric part with one configuration per size, like the hex parts. **With Modeled thread (for printing)** each is one size with a real thread, the bolt's over the whole shank, and the lengths are the ones the hex screw of that size offers. A typed outside diameter or head size is used when the part is made; the thread then holds it as one size.

## Threaded rod, printed screws and nuts

This is in the lab build. **Threaded rod**, **Printed screw** and **Printed nut** are listed with the line "PartCraft's own sizes". The thread's diameter and pitch come from the thread tables; the heads, the nuts and the lead-ins are ours.

1. Click {{ui:Standard part}}, then choose **Threaded rod**, **Printed screw** or **Printed nut**.
2. In **Thread family**, choose ISO metric coarse or fine, Unified coarse (UNC) or fine (UNF), Whitworth, trapezoidal, Acme or **Your sizes** (sizes you added in a [Thread](topic:threads) step).
3. In **Thread size**, choose the size. Inch and Whitworth sizes are named in inches and built in millimeters.
4. Rod and screw: type **Length (mm)**, from 5 to 500 (2 in is 50.8). A screw's length is measured from under its head.
5. Screw: choose the **Head**, then the [**Drive** and the **Bit or key**](topic:standard-parts#drive-bit-or-key). Nut: choose the **Shape**, hexagon or square.
6. Tick **Modeled thread (for printing)** for a real thread, check the **Clearance (mm)**, then {{ui:Open}}.

| Part | What it is | Starting values, from the thread diameter *d* |
|---|---|---|
| Threaded rod | Thread over its whole length, a lead-in at both ends | none |
| Hexagon head | For a wrench | across flats 1.6 *d*, height 0.65 *d* |
| Cylinder | A recess for a bit or key (hexagon socket to start) | head 1.5 *d* wide and *d* high |
| Countersunk | 90° cone that sits flush, with a recess | head 2 *d* wide |
| Knurled thumb | Turned by hand, straight ridges | 2.5 *d* wide, 0.8 *d* high |
| Round slotted | Domed, for a flat screwdriver | 1.8 *d* wide, 0.7 *d* high; slot 0.2 *d* wide, 0.3 *d* deep |
| Printed nut | Hexagon or square, thread through it, lead-in at both ends | across flats 1.6 *d*, height 0.8 *d* |

These are starting values of our own, not a standard's: a wrench or key you bought may not fit, so check the size or type your own. Every measure is a field; the number shown in an empty field is the starting value. **Thread length from the tip** (screws with a modeled thread) threads only that much of the shank; leave it empty to thread it all.

PartCraft refuses, in words, a socket or slot that leaves less than 1 mm of head, a length shorter than two pitches of the thread, and a nut with less than 1 mm of wall. A countersunk head is not offered on a thread too small for its socket.

A printed nut turns onto the printed screw and the threaded rod of the same family, size and clearance. As with any modeled thread, the two fit only when the nut is turned to its place along the thread.

**Printing:** print a screw standing on its head, or lying down for a stronger shank. Print a rod lying down, or standing with a brim if it is short.

**Long threads:** a modeled thread has about 8,000 triangles a turn, so an M8 rod 60 mm long has nearly 400,000 and is slow to work with. PartCraft makes a modeled thread of at most 160 turns (M8 × 200, M20 × 400) and says so when you ask for more; print a longer rod in pieces, or thread only the end of a screw. Without **Modeled thread** the length goes to 500 mm.

**With the Exact Solids add-on on**, a long modeled thread is far slower: an M8 rod 60 mm long had not finished after 4 minutes in our test. Turn the add-on off before opening a part with a modeled thread.

Without **Modeled thread** each is a parametric part with one configuration per size, with a plain shank or bore. With it, each is one size with no configurations, named with **modeled thread** after it.

### Drive, bit or key

The **Drive** is the shape of the recess a tool turns the screw by. You choose it apart from the head.

| Drive | Sizes under **Bit or key** | Depth of the recess |
|---|---|---|
| Hexagon socket | keys across flats in mm (1.3 to 36) and in inches (0.050 to 1 in) | 0.6 times the key size |
| Six-lobe | T5 to T100 | 0.45 times the diameter across the lobes |
| Square drive | 00, 0, 1, 2 and 3 (1.77 to 4.81 mm across flats) | 0.9 times the width |
| Slot | none: type the width and depth | what you type |
| None | hexagon and knurled thumb heads only, and their starting choice | |

A cylinder or countersunk head starts with the hexagon socket. The round slotted head always has its slot. A hexagon or knurled thumb head can take a recess too, when it has room.

**Bit or key** lists only the sizes the chosen head has room for on the chosen thread: at least 1 mm of head stays under the recess, the widest point of the recess is at least 1 mm narrower than the head (half a millimeter of wall each side), and the head lets the recess go at least two thirds of the depth above. A shallower recess is capped to leave that 1 mm. The largest size that fits is chosen to start. If you change the head or the thread size and your bit no longer fits, the largest that fits is taken and a line says so. A countersunk head has less depth, so it offers fewer sizes. **Typed size** gives you the two fields instead: the width and the depth of the recess. When no size fits, the list says so and Typed size is used.

**Play:** a printed recess comes out a little tight. PartCraft adds the **Print clearance** of the part you have open when you click {{ui:Standard part}} on each side of the bit's size, and keeps that value on the screw as its Print clearance. The list shows it, for example `T25, 4.43 + 2 × 0.15 mm`. With no Print clearance the recess is the nominal size. Set it first (see [Print clearance](topic:print-3d#the-parts-print-clearance)); changing it on the screw afterwards does not change the recess.

The tool sizes are nominal values and have not been checked against a copy of a standard. The six-lobe outline is our own drawing (six round lobes and six inward arcs reaching 0.72 of the diameter), not a standard's curve: print a short test screw and try it with your bit.

The part is named after its bit, for example `Cylinder screw M6×1 × 20 T30`. The drive and bit are saved in the file. With that screw open, {{ui:Standard part}} starts on its head, drive, bit, thread and length, so you can change one thing and make it again. Switching to another size of the screw's configurations keeps your bit where it fits and takes that size's largest where it does not; the part's name does not change with it.

## The gallery: pick a part by its picture

{{ui:File}} › {{ui:Standard part…}} opens a gallery of cards. Each card has a small line picture of the part, its name, its standard and the sizes it covers (read from the table, for example M3 to M24). Click a card to choose it; the {{ui:Size}} list below then holds that part's sizes. The pictures are drawn from our own built parts one after the other, so a card shows a plain icon for a moment until its picture arrives.

- **Search:** type a word, a standard or a size. `nut` keeps the nuts and the rivet nut, `4032` keeps one card, `M8` keeps the parts that have an M8 size ("m 8" works too). Case and spaces do not matter. Clear the box to see all cards. When nothing matches, the gallery says so.
- **Keyboard:** Tab goes from the search box to the cards; the arrow keys, {{ui:Home}} and {{ui:End}} move between them; {{ui:Enter}} or the space bar chooses the card. The chosen card has a check mark and a heavier border, not only a color.
- **The plain list stays:** the {{ui:Part (list)}} drop-down under the gallery is the same choice. Changing one changes the other. The thread, length, clearance and {{ui:Open}} work as before.

In an assembly, {{ui:Place}} with the source {{ui:Standard part}} shows the same gallery above its two lists. If the last click in the assembly picked the wall of a round hole, the size is chosen from that hole when you choose a screw, a nut or a washer: a screw gets the largest size that is not larger than the hole (the same rule {{ui:Fasten a hole}} uses), a nut or washer the size of that thread, and a line under the size says so, for example "Size chosen for the 9 mm hole". Other parts take no size from the hole. You can still pick any size by hand.

## Type its code instead

{{ui:Part from a code}} makes the same parts from a line such as `ISO 4017 M8x30`, with the length you type and the code kept as the part number: see [Part from a code](topic:part-from-a-code).
