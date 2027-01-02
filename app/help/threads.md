---
title: Threads on shafts and bores, drawn or modeled
summary: Put a metric, trapezoidal, Unified inch (UNC, UNF), Whitworth, G, R, Rc, Rp and NPT pipe, Acme, square, buttress or round thread on any round face, a shaft or a bore, with one start or several. Keep it cosmetic for drawings, or model the real helical thread for 3D printing, with a clearance so printed parts fit.
section: tasks
order: 62
keywords: thread, threads, your own sizes, custom thread size, thread size list, pcthreads, modelled thread, modeled thread, helical, helix, screw, bolt, nut, shaft, bore, external thread, internal thread, cosmetic thread, find threads, make plain, thread note, recognize threads, threads in a STEP file, metric thread, trapezoidal, acme, lead screw, Tr16x4, M10, inch thread, imperial, Unified, UNC, UNF, Whitworth, BSW, pipe thread, G thread, BSPP, ISO 228, G 1/2, G 1/4, taper pipe thread, tapered thread, R 1/2, Rc 1/2, Rp 1/2, parallel inside pipe thread, NPT, BSPT, ISO 7-1, 1/4-20, 3D printing, print, clearance, fit, left hand, tapped, square thread, buttress thread, round thread, multi-start, starts, lead, groove width, vise screw, jar lid, bottle cap
---

{{ui:Thread}} puts a thread on round faces: the outside of a shaft (an external thread) or the inside of a bore (an internal thread). PartCraft tells which from the face.

A thread is **cosmetic** at first: the face stays plain, the view draws the thread as dashed circles and the drawing sheet notes it, such as "M10×1.5 - 6g, thread 20 long". Tick **Modeled** to cut the real helical thread into the part, for 3D printing or a model that must look right.

## Thread a shaft or a bore

1. Build the shaft or the bore at the thread's size: a Ø10 shaft for an M10 bolt, or a Ø8.5 bore (the tap drill) for an M10 nut.
2. Click the round face, then choose {{ui:More}} › {{ui:Thread}}. With no round face selected, PartCraft asks you to click the faces, then {{ui:Done}}.
3. In the right panel, check the **Size**. **Fit to the face** picks the size by itself: for a shaft, the size whose major diameter is the shaft's; for a bore, the size whose minor diameter it fits.

The thread starts at the face's open end, where the part does not carry on along the axis: the free end of a shaft, the mouth of a bore. **Start at the other end** turns that round.

## Settings

| Setting | Choices | Default |
|---|---|---|
| **Form** | The thread family or shape: see the tables below | ISO metric |
| **Size** | Fit to the face, or one size from the list (not for Square, Buttress and Round) | Fit to the face |
| **Pitch (mm)**, **Depth (mm)**, **Groove width (mm)** | In the lab. Square, Buttress and Round only; empty takes PartCraft's own proportion | Empty |
| **Steep flank on the other side** | In the lab. Buttress only | Off |
| **Starts** | In the lab. 1 to 8 grooves; the panel shows the **Lead** they make | 1 |
| **The whole face** | Clear it to give a **Length (mm)**, measured from the start | Ticked |
| **Start at the other end** | The thread runs from the other end of the face | Off |
| **Hand** | Right hand or left hand | Right hand |
| **Modeled** | Cut the real helical thread | Off |
| **Clearance (mm)** | Shown when Modeled is ticked: how much smaller a shaft's thread is, and how much larger a bore's, all round | 0.1, or the part's Print clearance |
| **Follow the part** | In the lab. Shown when Modeled is ticked: the clearance is the part's **Print clearance** and changes with it | Ticked on a new thread |

A size that does not suit the face is built anyway, cut to the face, and the panel says so, such as "A Ø12 mm shaft is not M10's Ø10 mm". Several faces can share one Thread feature; with **Fit to the face**, each gets its own size.

## Thread families

Unified, Whitworth and Acme are in the lab build. Choose the family under **Form**; the **Size** list then shows that family's sizes.

| Form | Shape | Sizes | Used for | Written on a drawing |
|---|---|---|---|---|
| ISO metric | 60°, flat crests and roots | M1.6 to M64, coarse pitches | General hardware | M10×1.5 - 6g |
| Trapezoidal (Tr) | 30°, depth half the pitch | Tr8×1.5 to Tr60×9 | Metric lead screws | Tr16×4 - 7e |
| Unified coarse (UNC) | 60°, the same basic shape as metric | #1 to 4 in | Inch screws and bolts (ASME B1.1) | 1/4-20 UNC - 2A |
| Unified fine (UNF) | 60° | #0 to 1-1/2 in | Inch screws with a finer pitch (ASME B1.1) | 1/4-28 UNF - 2A |
| Whitworth (BSW) | 55°, rounded crests and roots | 1/8 to 4 in | British machinery (BS 84) | 1/2 BSW |
| G pipe thread | 55°, rounded crests and roots, parallel | G 1/16 to G 6 | Pipe fittings, pneumatic ports, gauge bosses (ISO 228-1) | G 1/2 A on a shaft, G 1/2 in a bore |
| R and Rc pipe threads | 55°, rounded crests and roots, taper 1:16 | 1/16 to 6 | Pipe joints sealed on the thread (ISO 7-1) | R 1/2 on a shaft, Rc 1/2 in a bore |
| Rp pipe thread | 55°, rounded crests and roots, parallel, bore only | Rp 1/16 to Rp 6 | Inside threads of pipe joints that seal against a taper male thread (ISO 7-1) | Rp 1/2 |
| NPT pipe thread | 60°, taper 1:16 | 1/16 to 24 | American pipe joints (ASME B1.20.1) | 1/2-14 NPT |
| Acme | 29°, depth half the pitch, flat crests | 1/4 to 5 in | Inch lead screws (ASME B1.5) | 1-5 ACME - 2G |
| Photographic filter | 60°, the same basic shape as metric, fine pitch | 25 to 105 mm | Lens filters, step rings, hoods and adapters | M52×0.75 |

An inch size's name gives its diameter in inches and, for UNC, UNF and Acme, the threads per inch: 1/4-20 UNC is a quarter inch with 20 threads to the inch. PartCraft models in millimeters, at 25.4 mm to the inch: that thread has a diameter of 6.35 mm and a pitch of 1.27 mm. A left-hand inch thread's callout carries **LH**. The class in a callout (2A, 2B, 2G) is written on the drawing only: the modeled shape is the basic profile, moved by the clearance.

**Fit to the face** reads a bore as the hole to be tapped, not as the thread's own diameter. A Ø10.5 mm bore takes 1/2 BSW; a Ø12.7 mm (half inch) bore takes 9/16 BSW. To choose another, pick it under **Size**.

### G pipe threads

This family is in the lab build. It holds the parallel pipe threads of ISO 228-1, for joints that do not seal on the thread itself (a washer or an O-ring seals them). The number in a G size is a pipe size, **not the thread's diameter**: G 1/2 is 20.955 mm across, with 14 turns to the inch.

| Size | Turns per inch | Major diameters (mm) |
|---|---|---|
| G 1/16, 1/8 | 28 | 7.723, 9.728 |
| G 1/4, 3/8 | 19 | 13.157, 16.662 |
| G 1/2, 5/8, 3/4, 7/8 | 14 | 20.955, 22.911, 26.441, 30.201 |
| G 1, 1 1/8, 1 1/4, 1 1/2, 1 3/4, 2 | 11 | 33.249, 37.897, 41.91, 47.803, 53.746, 59.614 |
| G 2 1/4, 2 1/2, 2 3/4, 3 | 11 | 65.71, 75.184, 81.534, 87.884 |
| G 3 1/2, 4, 5, 6 | 11 | 100.33, 113.03, 138.43, 163.83 |

- **Draw the shaft or bore by diameter, not by name.** For G 1/2 a shaft of about 20.955 mm; a bore of about 18.631 mm, the minor diameter. The panel shows **Minor diameter** for the size in use.
- A shaft's callout carries the tolerance class A, such as "G 1/2 A"; a bore's is "G 1/2". A left-hand thread adds **LH**. Class B is not offered.
- **Fit to the face** picks G 1/2 for a Ø21 shaft and G 1 for a Ø30.3 bore.
- A tapped hole takes these sizes too, under **Thread family**.
- A part that uses this family needs the lab build, or a later release, to open.

### Example: a G 1/2 pipe end

1. Sketch a circle of ⌀21 mm and extrude it 25.4 mm.
2. Click the round face, then {{ui:More}} › {{ui:Thread}}.
3. Set **Form** to **G pipe thread (parallel, 55°)** and leave **Size** at **Fit to the face**. The panel reads "G 1/2 A, thread 25.4 long".
4. Tick **Modeled**. The end now carries a real thread with rounded crests, 14 turns in its inch of length, and the panel reads "Minor diameter: 18.631 mm".

### Rp: the parallel inside pipe thread

This is in the lab build. **Rp** is the parallel thread of ISO 7-1 for a bore. A taper male thread (R) screws into it. It has the same shape and diameters as a G bore of the same size: Rp 1/2 has a major diameter of 20.955 mm, a minor diameter of 18.631 mm and 14 threads to the inch.

- Rp goes in a bore only. On a shaft: "Rp is the thread of a hole: for a shaft choose R or G." It does not go on a cone.
- It does not taper and has no gauge length. The callout is "Rp 1/2", with no class.
- The Thread panel shows the **Minor diameter** to bore to. A **Tapped** hole with the **Rp** family is bored at that diameter.
- {{ui:Find threads}} names a bore of this shape **G**, because the two shapes are the same. Change **Form** to Rp yourself if that is what it is.
- A part that uses Rp needs the lab build, or a later release, to open.

### Taper pipe threads: R, Rc and NPT

This is in the lab build. These threads narrow or widen by 1 mm of diameter for every 16 mm of length, so a joint tightens as it is screwed in. **R** is the shaft and **Rc** the hole of ISO 7-1 (55°); **NPT** (60°) is used for both.

- The thread starts at the open end of the face. A shaft's thread grows from there and a bore's narrows. **Start at the other end** turns it round.
- Draw the pipe end at the pipe's outside diameter (21.3 mm for 1/2) and a hole at about the minor diameter (18.6 mm for Rc 1/2, 18.3 mm for 1/2 NPT). The panel shows the major and minor diameter where the thread starts.
- The face itself stays as you drew it. **Modeled** cuts the tapered thread into it: the diameter of the thread grows along a shaft only up to the face's own diameter, after which the crests are flat.
- Sizes: R and Rc 1/16, 1/8, 1/4, 3/8, 1/2, 3/4, 1, 1 1/4, 1 1/2, 2, 2 1/2, 3, 4, 5 and 6; NPT the same and 3 1/2, 8, 10, 12, 14, 16, 18, 20 and 24.
- Up to 12 an NPT size is a pipe name: an 8 inch pipe is 219.1 mm (8.625 in) across. From 14 up it is the pipe's outside diameter in inches: a 14 inch pipe is 355.6 mm across. All NPT sizes from 2 1/2 up have 8 threads to the inch.
- R and Rc have their listed diameter (the G table's) at the gauge length from the small end of the shaft, which is the mouth of the fitting. NPT has its pitch diameter D − (0.05 D + 1.1) P at the pipe end, D the pipe's outside diameter in inches; at a fitting's mouth it is larger by the hand-tight engagement length over 16. The NPT thread depth is 0.8 P.
- Callouts read "R 1/2", "Rc 1/2" or "1/2-14 NPT"; a left-hand thread adds **LH**.
- A tapped hole takes **Rc** and **NPT** sizes under **Thread family**. It is drilled straight, at the minor diameter at the mouth less a sixteenth of the gauge length. **Modeled** cuts the tapered thread.
- Dryseal threads (NPTF), sealing faces and the sealing fit of a joint are not included. Check the sizes against the standard before you rely on a part for pressure.
- With Exact Solids on, the thread is drawn and called out; a modeled one is rebuilt on the mesh kernel.
- A part that uses these families needs the lab build, or a later release, to open. One with an NPT size from 8 up needs this PartCraft or a newer one.

### Example: a 1/2 NPT pipe end

1. Sketch a circle of ⌀21.3 mm and extrude it 14 mm.
2. Click the round face, then {{ui:More}} › {{ui:Thread}}.
3. Set **Form** to **NPT pipe thread (taper, 60°)** and leave **Size** at **Fit to the face**. The panel reads "1/2-14 NPT, thread 14 long", and where the thread starts, a major diameter of 20.716 mm and a minor diameter of 17.813 mm.
4. Tick **Modeled**. The end now carries a tapered thread: from the free end, its diameter grows by 1 mm in every 16 mm.

### A thread on a cone

{{ui:Thread}} also takes a conical face: the wall of a simple hole with a **Taper angle**, or a turned or tapered shaft.

- The crests and the roots lean with the face, so the thread is as deep at one end as at the other. The pitch is measured along the axis.
- The thread starts at the open end of the face (**Start at the other end** turns that round). **Fit to the face** chooses the size by the diameter at that start.
- A tapped hole has its own **Taper angle** (0 is a straight hole). The tap drill hole and the thread lean together, and the thread callout says the taper once. See [Holes](topic:holes#a-taper-on-a-hole).
- The cone may lean from 0.5° to 15° a side. Outside that, use a straight thread.
- A pipe thread (R, Rc, NPT) has its own taper of 1 in 16 on the diameter. It goes on a cone of that taper, within a tenth of a degree, and follows the face: it is not tapered twice.
- A cone whose thin end is too small for the thread's depth is refused.
- With Exact Solids on, a cone is taken too. A modeled thread is rebuilt on the mesh kernel, as on a straight face.
- A part with a thread on a cone, or a tapered tapped hole, does not open in earlier versions of PartCraft.

Not built: a relief groove on a cone, and a taper in the thread's callout for a thread on a tapered face.

### Photographic filter threads

This family is in the lab build. It holds the usual screw-in sizes of camera lens filters, on the ISO metric 60° profile, and the callout carries no tolerance class.

| Pitch | Diameters (mm) |
|---|---|
| 0.5 mm | 25, 25.5, 27, 28, 30, 30.5, 34, 35.5, 39, 40.5 |
| 0.75 mm | 37, 43, 46, 49, 52, 55, 58, 62, 67, 72, 77, 82 |
| 1 mm | 86, 95, 105 |

- The number in the name is the outer diameter of the thread. A filter's ring is an outside thread: make the shaft that diameter. The lens front is an inside thread.
- **For a modeled inside thread, draw the bore smaller than the name**: the diameter less about 1.08 × pitch, so Ø48.19 for M49×0.75 and Ø51.19 for M52×0.75. **Fit to the face** picks the size from either bore; at the full diameter there is nothing left for teeth, and the panel says so.
- A size that is not listed can be added under **Your sizes** as ISO metric, which has the same shape.
- **Printing**: a 0.75 mm pitch thread is only about 0.4 mm deep, and a 0.5 mm one less than 0.3 mm. Print the ring flat, with the thread's axis upright, in layers of 0.12 mm or finer, use a resin printer if you can, and try a short test ring on the real lens before the whole part. Set **Clearance** for your printer.
- A part that uses this family needs the lab build, or a later release, to open.

### Example: a filter ring

1. Sketch a circle of ⌀52 mm and extrude it 5 mm.
2. Click the round face, then {{ui:More}} › {{ui:Thread}}.
3. Set **Form** to **Photographic filter** and leave **Size** at **Fit to the face**. The panel reads "M52×0.75, thread 5 long".

### Example: a quarter-inch stud

1. Sketch a circle of ⌀6.35 mm and extrude it 25.4 mm. In a number box you can type `0.25in` and `1in`.
2. Click the round face, then {{ui:More}} › {{ui:Thread}}.
3. Set **Form** to **Unified coarse (UNC, 60°)** and leave **Size** at **Fit to the face**. The panel reads "1/4-20 UNC - 2A, thread 25.4 long".
4. Tick **Modeled**. The stud now carries a real thread, 20 turns in its inch of length.

A part that uses one of these families, a square, buttress or round thread, or more than one start needs the lab build, or a later release, to open.

## Square, buttress and round threads

These three are in the lab build. They follow no standard and have no size list: the diameter comes from the face, and you give a pitch and, if you want, a depth and a groove width. The proportions used for empty boxes are PartCraft's own.

| Shape | Empty **Depth** | Empty **Groove width** | Good for |
|---|---|---|---|
| Square | Half the pitch | Half the pitch | Vise and press screws |
| Buttress: one flank 7° from square to the axis, the other 45° | 0.6 × pitch | What leaves equal flats at the top and bottom (about 0.84 × pitch) | A load that pushes one way |
| Round: 30° flanks, rounded top and bottom | Half the pitch | About 0.63 × pitch | Jar lids, caps, printed parts |

- **Pitch**: left empty, it is the trapezoidal pitch of the nearest diameter (8 to 60 mm), otherwise a tenth of the diameter to the nearest 0.5 mm. A Ø20 face takes 4 mm.
- **Groove width** is measured along the axis at the thread's outer diameter. The ridge left is the pitch less the groove. On a round thread it is measured between the flanks carried on to that diameter.
- **A shaft** is threaded into its own diameter: a Ø20 shaft gives a Ø20 thread.
- **A bore** is read as the hole to be threaded, so the thread is two depths larger. To fit a Ø20 shaft thread 2 mm deep, make the bore Ø16. The callout under the settings gives the diameter.
- Give both parts of a pair the same shape, pitch, depth, groove width, starts and hand.
- On a **buttress** shaft the steep flank faces away from the end where the thread starts; on a bore it faces toward it, so a shaft screwed into the end where the bore's thread starts fits with the same settings. If yours goes in from the other end, tick **Steep flank on the other side** on one of the two.

A thread cannot be built when the groove is as wide as the pitch, when it is too narrow for the flanks, or when the depth is half the face's radius or more. The panel says which, with the number.

### Print 90°: a thread that prints without supports

**Print 90°** is a fourth shape of this kind, made for printing. It is a symmetric V whose two flanks are each 45° to the axis, so the steepest overhang of the printed thread is 45° whichever way up the part is printed, and a printer draws it without supports. Empty boxes take PartCraft's own proportions: a depth of 0.375 × the pitch, and a crest flat and a root flat of an eighth of the pitch each. The panel reads the depth and the two flats. This shape follows no standard.

- **Depth** typed moves the flats (they stay equal unless you also type a **Groove width**). A depth the pitch cannot hold, because the two flanks would need more than the pitch, is refused with the numbers.
- The diameter comes from the face and a bore is the hole to be threaded, as for the shapes above: a Ø20 shaft with a pitch of 3 takes a bore of Ø17.75, whose thread is Ø20.
- The **Clearance** moves a 45° flank sideways as it moves the profile in or out, so a printed pair has a gap on both flanks: the clearance times the square root of 2 measured square to the flank (0.1 mm of clearance on both parts leaves a gap of 0.14 mm).

### Example: a vise screw

1. Sketch a circle of ⌀20 mm and extrude it 40 mm.
2. Click the round face, then {{ui:More}} › {{ui:Thread}}.
3. Set **Form** to **Square**, type 4 under **Pitch (mm)** and tick **Modeled**. The shaft gets a groove 2 mm wide and 2 mm deep along its whole length.
4. Choose 4 under **Starts**. Four grooves now begin round the end, and the panel reads "Lead: 16 mm".

## Several starts

**Starts** works with every form. The thread then has that many grooves side by side, and one turn moves the screw by the **lead**: pitch × starts. A jar lid with four starts closes in a quarter of the turns. The drawing note says both, such as "M20×2.5 (2 starts, lead 5) - 6g, thread 40 long".

**How steep:** the lead angle at the outside diameter, atan(lead ÷ (π × diameter)), may be at most 45°, so the lead may be at most π × the diameter (62.8 mm on a Ø20 thread). A worm-like thread of Ø20, pitch 5 and 8 starts has a lead of 40 mm (about 32°) and builds, with the matching bore. Pitch 8 with 8 starts (lead 64) is refused, in words that name the lead, the diameter and the largest lead allowed. Every form (metric, trapezoidal, square, buttress and round), shaft and bore, right and left hand, builds up to the limit, and a shaft and its bore with the same clearance do not overlap. A size of your own is refused at the same lead.

## End a thread in a relief groove

A thread cannot be cut right up to a shoulder, so a groove is turned there and the thread runs out into it. Turn on **Relief groove** in the Thread panel and the groove is cut at the far end of the thread's run, away from where the thread starts. A thread over a whole shaft gets its groove against the shoulder; in a blind bore the groove is at the bottom. The thread becomes shorter by the groove's width, and the drawing note ends with the groove, such as "M10×1.5 - 6g, thread 15.5 long, relief groove 4.5 × Ø7.926".

Three sizes set the groove. Leave one empty and it takes the starting value, which you see in the field; type one to keep it, clear the field to go back.

| Size | Starting value | Meaning |
|---|---|---|
| **Width** | 3 × pitch (pitch × starts for several starts) | The groove's length along the axis |
| **Groove diameter** | A shaft: the root diameter less 0.3 × pitch. A bore: the major diameter plus 0.3 × pitch | The diameter at the bottom of the groove. A modeled thread's clearance moves it the same way as the thread |
| **Corner radius** | 0.5 × pitch | The two inner corners, never more than half the width or the groove's depth |

:::note
The starting values are PartCraft's own proportions from the pitch. They are not the sizes of any published standard, and no table of standard groove sizes is built: type the sizes your drawing calls for.
:::

The groove is cut whether the thread is drawn or modeled, and with Exact Solids on. A groove wider than the face, a groove wider than the shaft (or not wider than the bore), and a groove that leaves less than one pitch of thread are refused in words, and the part before the thread still builds. A part with a relief groove needs this PartCraft or a newer one to open.

## Chamfer the ends

A chamfer at the end of a thread lets a nut or a screw start without catching. In the Thread panel, **End chamfer** offers **None**, **Start**, **Far end** and **Both**. The start is where the thread begins; the far end is the other end of its run, and choosing it never moves the start. Tick **Start at the other end** to swap the two ends.

On a shaft the chamfer is a cone that narrows toward the end; in a bore it widens the mouth. **Size** is how deep the cone cuts at the very end, measured across the radius. **Angle** is measured from the thread's axis, from 15° to 75°. A size of 2 at 30° is 2 mm deep at the end and about 3.46 mm long. Left empty, the size is the thread depth plus a tenth of the pitch and the angle is 45°. These are PartCraft's own starting values, not a standard's.

The chamfer is cut whether the thread is drawn or modeled, and with Exact Solids on, where its faces are true cones. The drawing's thread note does not mention it: dimension the chamfer on the drawing if it has to be made to size.

The following are refused in words, and the part before the thread still builds: a far end chamfer on a thread that stops short of the end of the face, or one with a relief groove; a start chamfer where the thread starts against material; a chamfer on a cone or a taper pipe thread; and a size that does not fit the face or the thread's length. A far end that meets a shoulder or the bottom of a bore gets its chamfer there too, as a V-shaped run-out. A part with an end chamfer needs this PartCraft or a newer one to open.

## Modeled threads for 3D printing

A modeled thread follows the standard basic profile: ISO 68-1 for metric threads (flat crests and roots, 60° flanks), ISO 2901 for trapezoidal ones (30° flanks), and the shape of its own family for an inch thread. The **Clearance** moves the whole profile in (a shaft) or out (a bore) so printed parts screw together:

- **0.1 to 0.2 mm** suits most printers. Print a test bolt and nut first.
- **0** is the standard profile, for parts that are machined or for checking a fit.

A bolt and a nut with the same clearance never touch along their flanks: the gap between them is twice the clearance, all round. On a square or buttress thread, whose flanks stand square or nearly square to the axis, a modeled bore also moves each flank by the clearance along the axis; the shaft keeps the groove width as given. A printed pair of these shapes has not been tried yet.

### Model to the class

For an ISO metric size (a size from the list, or a size of your own of the metric form), tick **Model to the class** under **Modeled thread**. The thread is then made at the middle of its tolerance class instead of at the basic profile: the pitch diameter at the middle of its limits (the whole profile moves), and the crest flat adjusted so that the major diameter of a shaft, or the minor diameter of a bore, is at the middle of its own limits. Type the class in **Class** (shaft: 6g, 6h, 4h, 6e, 8g; bore: 6H, 5H, 7H, 6G; a class of two parts, such as 4g6g, is read as pitch diameter then crest). Left empty it is 6g for a shaft and 6H for a bore, or the class of your own size. A class the table does not know is refused in words that list what can be typed. A shaft class given to a bore is turned to the bore's letter (6g becomes 6G).

The panel shows the limits used and the diameters made, for example for an M10 shaft in 6g: major diameter 9.968 to 9.735 and pitch diameter 8.994 to 8.861, made at 9.852 and 8.928; for a bore in 6H: minor diameter 8.376 to 8.682 and pitch diameter 9.026 to 9.202, made at 8.529 and 9.114. All are in millimeters, whatever the unit shown.

- The limits are worked out from the standard's formulas; they were not checked against the standard's tables and can differ from them by a few micrometers. For inspection use the standard's tables.
- The **Clearance** (print gap) is applied on top of the class, after it. A part meant for machining wants a clearance of 0: nothing changes it for you.
- The rounded root of a real thread is not modeled; the minor diameter of a shaft follows the profile.
- Off, the thread is the basic profile as before. The switch is saved with the part; an older PartCraft that does not know it reads the part and builds the basic profile.
- It is not available for the other families or the shapes above. Exact Solids does not model threads; its cosmetic thread keeps the callout.

A part can have one **Print clearance** (**Export › Check for 3D printing**): threads with **Follow the part** ticked, as new ones are, take it, and a number you type on a thread is that thread's own. See [Get a part ready for 3D printing](topic:print-3d), which also has the gap ladder that finds the number.

:::tip
Fine pitches print poorly: M3 and smaller, or a pitch under 0.5 mm, is close to what a 0.4 mm nozzle can draw. Model larger threads, and use a heat-set insert or a tapped hole for small ones.
:::

A modeled thread is part of the solid: STL, 3MF and STEP exports carry it, and Measure measures it. It makes the part heavier to rebuild: an M10 thread 20 long is about 150,000 triangles.

For a ready-made nut, screw or bolt with a real thread, tick **Modeled thread (for printing)** in {{ui:Standard part}} instead of building one: see [Standard parts](topic:standard-parts).

## Find threads in an opened file

A STEP or mesh file from another program often has its threads modeled as real grooves. They make the part heavy, and a drawing of it shows no thread note. **Find threads** reads them. It is in the lab build.

Open the file, then choose {{ui:Views}}, {{ui:Find threads}} (in the ribbon: **Evaluate**, then **Measure**), or search for it by name. When an opened file has modeled threads, the status line also offers **Find threads…**; To switch that line off, untick {{ui:Say when an opened file has modeled threads}} in {{ui:Settings}}; Find threads still works from the menu. A body of more than 1.5 million triangles is searched only when you choose Find threads.

Each row says where the thread is (outside or inside), its name when a size in the lists fits, major and minor diameter, pitch, length, hand, starts and how sure the reading is, with the reason. Click a row to paint and zoom to the thread. Knurls, ring grooves and coil springs are not listed as threads. The heading has a count of shapes left out; it does not take in every ring groove or knurl. **Save as CSV** writes the list.

Tick rows and choose {{ui:Make plain with a thread note}}. For each thread the history gets two steps, and one Undo takes both back:

- **Make plain** fills an outside thread to a plain cylinder (or cone) of the named size's major diameter, or the measured one when no size fits. Inside, it leaves a plain hole of the tap drill size, or of the measured minor diameter.
- An ordinary cosmetic **Thread** on that face, so a drawing shows the thread and its callout, and [Cut cosmetic threads in the file](topic:threads#cut-cosmetic-threads-in-the-exported-file-only) can cut it for real again.

The opened body is not changed: suppress or delete the steps to get the grooves back. A chamfer or run-out beyond the thread's length stays; a run-out inside it becomes plain. A thread with no listed size gets a size of its own, kept in the part; a tapered thread with no listed size gets no note.

To try it on a part of your own: put an M8 Thread on an 8 mm shaft with {{ui:Modeled (real thread geometry, for 3D printing)}} ticked, export it with {{ui:STEP AP242 (exact solid)}}, and open that file. Find threads lists one outside thread, M8x1.25, right hand, one start. Tick it, choose {{ui:Make plain with a thread note}}, and the shaft turns plain with a cosmetic M8x1.25 thread on it.

Limits: with fewer than six mesh points to a turn no size is named. A thread of less than about one turn is not found. With Exact Solids on, a body read as triangles is built by the default kernel only.

## Cut cosmetic threads in the exported file only

A part can stay light while you work on it and still give a printer or another program real threads. When a part has cosmetic threads (a Thread feature or a **Tapped** hole without **Modeled**), exporting it asks, in **Threads in the exported file**:

- **Cut cosmetic threads in the file.** Off: the file is written as before, with a plain shaft and a drilled hole. On: the file is written from a copy of the part in which every cosmetic thread is modeled. The copy is dropped afterwards. The open part, its history, its unsaved mark and Undo do not change.
- **Thread clearance, mm.** It starts at the part's **Print clearance** if it has one, else 0.1. It applies to the threads being cut; a thread you already modeled keeps its own.

The window says how many threads will be cut (more than 40 gets a warning). A second window shows the work going on; **Cancel** stops it and writes no file. What you chose is offered again at the next export, until you reload the page. **Export › Cut cosmetic threads in the file…** sets the choice on its own; on a part with no cosmetic thread it is greyed and says there is none.

It applies to STL, 3MF, STEP, OBJ, GLB, PLY and FBX from the Export menu, one body from the Bodies list, **Check for 3D printing**, **Scaled for printing**, **Split for printing** and **Export on every save** (which keeps the choice with the part and asks nothing on Save). It does not apply to assemblies, drawings (the callouts stay), IGES, BREP, packages, variant packs, the past step of the history, or an assistant's export.

- A thread that cannot be cut is named, left cosmetic in the file, and the file is written with the others.
- If a later step of the part no longer builds once the threads are cut, or a step needs Exact Solids to build, no file is written and the message names the step.
- The file holds the threads as flat facets, in STEP too, and is much larger: a small block with an M8 and an M10 thread makes an STL of about 9 MB and a STEP file of about 200 MB.
- An older PartCraft that saves the part keeps **Export on every save** but not this choice.

## Sizes of your own

For a size the lists do not have, click **Your sizes…** beside **Size** in the Thread panel.

- **Add:** give the size a **Name**, a **Form** (ISO metric, trapezoidal, UNC, UNF, Whitworth or Acme), the **Major diameter** in mm, the **Pitch** (in mm, or in threads per inch), the number of **Starts**, a **Class on a shaft** and a **Class in a bore** (each is optional) and, if you like, a **Note**. Names must be different from each other and from the built-in sizes. **Change** and **Remove** are on each row.
- **Class:** an empty class box keeps the usual class of the form (6g and 6H for ISO metric), shown in the box as a hint. Type a class of your own, such as 4g6g or 5H (1 to 12 letters, digits, spaces, slashes, dots or hyphens), and the callout and the drawing's thread note write it on a shaft or in a bore. Type **none** to write no class. The class is written, not modeled. A PartCraft older than 0.16 opens the size and writes the usual class.
- **Refused with the reason:** a pitch that is not smaller than the diameter, a lead (pitch times starts) steeper than 45° at the diameter (above π × the diameter), and a thread depth that leaves too little core.
- **Use:** your sizes are listed in **Size** under their form, after the built-in ones, marked *(yours)*. **Fit to the face** considers them. The thread's note on the drawing writes the name you gave. Picking a size with several starts sets the starts of the thread.
- **With the part:** a size a thread uses is copied into the part file, so the part builds on a computer that does not have your list. Opened there, the size shows as *(kept in the part)*. If the part and your list have a size with the same name but different numbers, the part's numbers are used for that part. Removing or changing a size in your list changes the threads that use it; the part saved afterwards carries the new numbers.
- **The list:** it is kept in this browser, like other PartCraft settings. It is not on an account or a server.
- **Share it as a file:** **Save the list** writes one file, `.pcthreads.json`. **Open a list** reads one and adds the names your list does not have. If a name is already in your list, PartCraft asks once whether to **Replace** those sizes or **Keep** yours. A file that is not a list is refused, and says why.

Sizes of your own are for the forms with a size list; square, buttress and round threads already take a typed pitch, depth and groove. They work on the default kernel, as the built-in sizes do.

## Tapped holes

A **Tapped** hole takes ISO metric, UNC, UNF, Whitworth, G, Rc, Rp and NPT pipe or Acme sizes under **Thread family**. It has a **Modeled** switch too, with the same **Clearance**. A tapped hole's thread is right hand; for a left-hand one, drill a plain hole and put a Thread on it. See [Drill holes and counterbores at sketch points](topic:holes).

## When a thread does not build

- "A thread goes on a round face (a cylinder): a shaft or a bore." The face picked is flat or curved some other way.
- "No standard size fits a round face of Ø0.6 mm: choose a size." Fit to the face found nothing within 12 % of the face. Choose a **Size**, or change the face.
- "A face this thread was on is gone (…). Pick it again." An earlier change removed the face. Click {{ui:Pick faces}} and click the face again.

:::note
Parallel G and Rp and taper R, Rc and NPT pipe threads are built; dryseal (NPTF) threads are not. Threads on a cone are described above; thread run-outs and relief groove sizes by standard are not built yet; a plain relief groove with sizes you set is, and so are chamfers at the thread's ends. The exact kernel does not build threads yet: with Exact Solids on, a part with a modeled thread is rebuilt on the mesh kernel, and PartCraft says so.
:::
