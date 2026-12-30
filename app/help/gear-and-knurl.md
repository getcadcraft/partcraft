---
title: Gears and knurl: toothed gears from a module and a tooth count
summary: The Gear feature makes a real toothed solid from typed numbers: spur, helical, herringbone, ring (internal), bevel, crown and worm gears, worm wheels, ratchet wheels, hypoid pairs with crossing shafts and straight racks, with involute or cycloidal teeth, and with Pair it makes the meshing second gear in the same step. Knurl cuts straight or diamond grooves round a shaft. Globoid worms, profile shift and belts are not built; V, rope and timing belt pulleys are in Printed hardware.
section: tasks
order: 66
keywords: gear, spur gear, helical, herringbone, ring gear, internal gear, rack, involute, cycloidal, bevel gear, crown gear, face gear, worm, worm wheel, hypoid, hypoid gear, spiral bevel, offset gears, ratchet, ratchet wheel, pawl, saw teeth, gear pair, meshing pair, module, teeth, pressure angle, backlash, knurl, knurling, diamond knurl, grip, pitch
---

A **gear** here is a feature in the history, like Extrude: you type a module and a tooth count and PartCraft builds the toothed solid. This page shows a pair of meshing gears and a knurled shaft first, then every setting. In the lab build only.

A frame of slotted profile can add a pair of gears to one of its members from its own panel: see [Drives on the frame](topic:structural-members#drives-on-the-frame).

## Worked example: a 20-tooth and a 40-tooth gear, then a knurled shaft

You can repeat this in a few minutes in the lab build. Start a new part; no sketch is needed.

### Make the 20-tooth gear

1. Open **More** in the Features group and choose {{ui:Spur gear}} under Gears and knurl.
2. A gear stands on the top plane: module 2, 20 teeth, pressure angle 20 degrees, face width 10, bore 8. Under the properties it reads pitch diameter 40, tip 44, root 35 (all in mm).
3. To read the mate's numbers, type 40 in **Mating gear teeth**. It says the center distance is 60 mm, the ratio 2, and that the mate must be turned 4.5 degrees so a tooth space faces this gear.

### Add the 40-tooth gear at the center distance

4. Choose {{ui:Spur gear}} again. It is a second gear, added to the first (Add): the mesh kernel keeps one solid, so a second gear is an Add, not a New body.
5. Set **Teeth** to 40, **Center across** to 60 (the center distance: (40 + 80) / 2 = 60 mm) and **Turn** to 4.5 degrees. Look from the top: the teeth of the small gear sit in the tooth spaces of the large one.
6. To check the fit, move **Center across** to 59.5: the two gears now overlap and the volume of the part drops by the overlap, which means a clash. Put it back to 60. For a running fit give each gear half of the backlash you want in **Backlash**, for example 0.05 each.

### Make a bevel pair in one step

You can repeat this in the lab build too; it needs no sketch.

1. Choose {{ui:Spur gear}}, then in Properties set **Kind** to **Bevel**.
2. Type **Module** 2, **Teeth** 20, **Mating gear teeth** 40 and **Shaft angle** 90. Under the properties you read the pitch cone angles 26.57 and 63.43 degrees and the cone distance 44.72 mm.
3. Type **Backlash** 0.1 and tick **Pair**. Both bevel gears appear, their axes at 90 degrees and meeting at one point, with a tooth of each in a space of the other.
4. For a worm drive instead, set **Kind** to **Worm**, **Module** 2, **Starts** 1 and **Wheel teeth** 30, and tick **Pair**: the read-out gives ratio 30 and lead 6.283 mm, and the wheel is placed at the center distance shown.

Both gears belong to the one feature, so editing or deleting the feature changes both.

### Knurl a shaft

7. Start a new part with a {{ui:Cylinder}} (diameter 20, height 30, from the Ready shapes list), then click the round side of the shaft in the view.
8. Choose {{ui:Knurl}} (Features, More, under Gears and knurl). Type **Pitch** 1 and **Groove depth** 0.4. The panel says 63 grooves: round(π × 20 ÷ 1). Change the pattern to **Diamond** for crossing grooves; it takes a moment longer to build.

## Gear


1. Choose {{ui:Spur gear}}, {{ui:Helical gear}}, {{ui:Herringbone gear}}, {{ui:Ring gear}} or {{ui:Rack}} in the Features group (Features, More, under Gears and knurl). With a flat face picked, the gear goes on that face at the picked point; otherwise on the top plane.
2. Type the **Module**, the **Teeth** and the **Pressure angle**, the **Face width** and, for an external gear, the **Bore**. Every number can be a parameter or an equation.
3. Choose Add, Cut, Intersect or New body. **New body** builds only as the first body, because the mesh kernel keeps one solid: use Add for a second gear.

| Kind | Teeth are | Also takes |
|---|---|---|
| **Spur** | straight, along the axis | bore |
| **Helical** | turned by the **Helix angle**, right or left hand | bore, hand |
| **Herringbone** | two mirrored helical halves, each half the face width | bore, helix angle |
| **Ring** | internal, cut into a ring | **Rim thickness** outside the roots (no bore) |
| **Rack** | straight, along the plane's first axis | **Base thickness** under the roots; Teeth is the number of teeth, the length is teeth × π × module |

**Module and pressure angle are measured in the plane of rotation** (the transverse plane). A helical gear therefore has the same cross-section as a spur gear with the same numbers; the normal module (module × cos of the helix angle) is shown under the properties. The gear's first tooth is on the plane's first axis; a rack lies along it with its teeth pointing along the second axis, its pitch line through the position you give.

### What the numbers mean

- The tooth form is the involute of the base circle, cut by the ISO 53 basic rack (20 degrees, addendum 1 module, dedendum 1.25 modules). Pitch diameter = module × teeth, tip = pitch + 2 modules, root = pitch − 2.5 modules, base = pitch × cos(pressure angle). They are shown under the properties.
- **Backlash** makes each tooth thinner on the pitch circle by that many millimeters (a ring gear's tooth space wider). For a pair, give each gear half of the backlash you want between them.
- The **root** is a rounded fillet of 0.38 module (the published basic-rack tip radius; not checked against the standard's text here), not the curve a hob would cut.
- With **fewer teeth than 2 ÷ sin² of the pressure angle** (17.1 at 20 degrees) a hob would undercut the root. PartCraft says so in words and draws the full involute without undercut.
- A **mating gear**: type its tooth count under **Mating gear teeth** to read the center distance, the ratio, the contact ratio (external pairs), and how far to turn the mate so a tooth space faces this gear. Put the mate on the plane's first axis at the center distance, as a second Gear with Add.

### A bore for a motor shaft

A gear (spur, helical, herringbone) or a face coupling can have a **Bore shape** of **Round**, **D** (one flat) or **Double D** (two flats). **Bore** stays the shaft's diameter. Once the bore is more than 0 and the shape is not round, **Flat** and **Bore clearance** show.

- **D**: **Flat** is the distance from the flat to the far side of the shaft (a 5 mm shaft with its flat at 4.5). The flat keeps the size you typed; the round part and the far side take the **Bore clearance**, so 5 / 4.5 with 0.1 is 5.2 across the round and 4.6 over the flat.
- **Double D**: **Flat** is the width across the two flats; each flat moves out by the clearance.
- **Usual shafts** fills the bore, the shape and the flat in one step (5 mm D at 4.5, 6.35 round, 6.35 D at 5.85, 8 round, 8 D at 7, 3 D at 2.5, 4 D at 3.5). They are usual sizes only: check them against the motor's data sheet. A round bore ignores the flat and the clearance.
- A hole whose round part, with the clearance, comes closer to the tooth roots than a round bore may (a face coupling: reaches the inner diameter of the teeth) is refused, with the reason.
- A part with a D or double-D bore saves as file version 40; an older PartCraft refuses it instead of cutting a round hole. A round bore saves as before.

**Bore turn and Half tooth.** A D, double D or splined hole can be turned about the gear's axis: once the bore is more than 0 and the shape is not round, **Bore turn (degrees)** shows, 0 to start. Only the hole turns; the teeth stay where they are.

- A positive angle turns the hole **counter-clockwise seen from the side the gear's plane faces** (looking down on a gear that stands on the Top plane), the same way as the gear's **Angle**. With 0, a D flat faces the gear's first axis. The line under the properties says where the flat points.
- **Half tooth** sets the turn to half a tooth pitch, 180 ÷ teeth degrees (9 for 20 teeth; exactly 180 ÷ 17 for 17). It is for pairs: two gears on flats that line up can then meet tooth to space. A face coupling and a ratchet wheel have the button too; a worm has the field but no button, because it has starts and no teeth round its own axis. A ring gear and a rack have no bore.
- The value may be from -360 to 360, and may be a parameter or an equation like any number here.
- With **Pair**, the second gear takes the same turn.
- A part with a turned hole saves as file version 159; an older PartCraft refuses it instead of cutting the hole unturned. A turn of 0, or a round bore, is not written.

**Splined.** For a shaft with splines all round, choose **Bore shape** **Splined**. **Bore** is the shaft's outside diameter D across the tips of its splines, **Splines** is how many there are (a whole number from 4 to 60, 25 to start) and **Spline root diameter** is the shaft's diameter across the bottoms of its grooves (more than half of D and less than D; when you first choose Splined it is filled as 0.9 of the bore). Measure your shaft or read its data sheet: the numbers are yours to type.

- The shaft is a star of 2 times the number of straight sides. The hole is that star moved out by **Bore clearance** on every side, measured along the radius: a hole for a 6 mm shaft with 25 splines, root 5.4 and clearance 0.1 reaches 3.1 mm from the axis at its widest points and 2.8 mm at its narrowest. One of the widest points faces +x, so two gears made alike line up.
- **Flat** is hidden for a splined bore. A splined hole prints tight: try the clearance on a test ring first.
- A spur, helical or herringbone gear, a face coupling and the other kinds with a bore take it, in both the mesh and Exact Solids builds. The reach of the hole, with the clearance, is held to the same wall as the other bore shapes.
- A part with a splined bore saves as file version 40, like a D bore; **Splines** and **Spline root diameter** are written only for a splined bore, so every other part saves as before.

### What it does not do

- The flanks are facets exactly on the involute: how many follows the **Curves** setting, so a volume is a little under the exact one. No strength, wear or life of a gear is worked out; the numbers are geometry only.
- Globoid worms, belts (V, rope and timing belt [pulleys](topic:printed-hardware) are in Printed hardware), and profile shift are not built (bevel, crown and worm gears, cycloidal teeth and the meshing pair are: see below). A ring gear is a spur gear (no helix).
- With Exact Solids on, a part with a gear is built by the mesh kernel as a whole, and the app says so. The one exception is the [ratchet wheel](topic:gear-and-knurl#ratchet-wheel), which Exact Solids builds with true flat and round faces.

## Bevel, crown and worm gears, cycloidal teeth, and the meshing pair

Pick the **Kind** in Properties after adding a gear. The formulas are the ones in any machine-design textbook (Tredgold's approximation for bevel teeth, the basic rack for the rest). Where a proportion is a convention it is said: the addendum is 1 module and the dedendum 1.25 modules, as for the other gears. A part that uses any of these saves as file version 52; an older PartCraft refuses it rather than build something else.

### Bevel (straight teeth)

Type the **Module** (at the large end), **Teeth**, **Mating gear teeth**, the **Shaft angle** (90 degrees to start) and the **Face width** (along the cone). Under the properties you read:

- the two **pitch cone angles**, from tan δ = sin Σ ÷ (mate teeth ÷ teeth + cos Σ): for module 2, 20 teeth, mate 40 and 90 degrees they are 26.57 and 63.43 degrees;
- the **cone distance** R = module × teeth ÷ (2 sin δ), 44.72 mm in that example;
- the **outside diameter** (pitch diameter + 2 module × cos δ) and the ratio.

The face width is at most **a third of the cone distance**; a wider one is cut down to that and the app says so. The tooth at the large end is the involute of the **back-cone equivalent gear** (Tredgold: teeth ÷ cos δ teeth, the same module), carried to the plane through the pitch point and tapered to the apex, so every tooth edge runs through the apex. The two ends are flat. It is a close approximation, not a generated bevel tooth. The bore is straight.

### Crown (face gear for a spur pinion)

A crown gear has its teeth on the flat face. Type the **Module**, **Teeth**, **Pinion teeth** (for the read-out), the **Face width** (radial, at most a third of the pitch radius, else cut down and said) and the **Base thickness** under the teeth. It is built as the limit of a bevel gear with a 90 degree pitch angle: the flanks are the straight flanks of the basic rack, and the tooth height and width grow in proportion to the radius. **The flank is that approximation, not a generated face-gear flank.** Under the properties you read the ratio, the pinion's pitch diameter and where its axis sits above the crown's base face. A crown with Pair is not built.

### Worm and worm wheel

- **Worm**: **Module** (axial), **Starts** (1 to 4), **Worm pitch diameter** (mm), **Pressure angle**, **Face width** (its length), **Hand**, and **Wheel teeth** for the read-outs and Pair. The thread is the basic rack's trapezoid section along the axis. You read the **lead** (starts × π × module, 6.283 mm for module 2 with 1 start), the **lead angle** and, with the wheel's teeth, the **center distance** (worm diameter + module × wheel teeth) ÷ 2 and the **ratio** (wheel teeth ÷ starts): 40 mm and 30 for a 20 mm worm and a 30-tooth wheel.
- **Self-locking** is a rule of thumb only: a lead angle under about 5 degrees is likely to hold itself, over it is not. Friction, lubricant and vibration decide; nothing is worked out.
- **Worm wheel**: **Teeth**, the worm's **Starts** and **pitch diameter** (they give the lead angle), **Hand**, **Face width**. It is a helical gear at the worm's lead angle with the worm's hand. A **Throat radius** (0 = none) hollows the rim round the worm: the tip at mid-width is then the center distance minus that radius, and the teeth stand taller toward the faces. The throat must be between the worm's root radius plus clearance and the wheel's pitch circle; the app gives the range.

### Cycloidal teeth

Spur, helical, herringbone gears and racks have a **Tooth form**: Involute (as before) or **Cycloidal**. Above the pitch circle the flank is an epicycloid, below it a hypocycloid, both drawn by the same **Rolling circle diameter**. Typed 0, it is 6 modules: half the pitch radius of a 12-tooth mate, for which the hypocycloid is a straight radial line. Two gears (or a gear and a rack) mesh when both use the same rolling circle. No fillet is drawn at the root; undercut is not worked out for this form. A ring gear, a bevel, crown or worm gear does not take it.

### Pair: the meshing pair as one feature

Tick **Pair** on a spur, helical, bevel, worm or worm wheel gear and the feature makes **both gears**. The second is placed at the working center distance (or, for bevel, on the same apex at the shaft angle) and turned so a tooth sits in a space; a helical mate has the other hand; a worm makes the wheel (and a wheel the worm). The **backlash** you type is shared, **half on each gear**; for the mesh to run, give it a little, for example 0.1. The number of teeth of the other gear is the **Mating gear teeth** (or Wheel teeth) field.

Both bodies belong to the one feature. **Add** adds both, **Cut** cuts both, and **New body** works only as the first body, as for a single gear. The mesh kernel keeps one solid, so the two gears are two separate pieces of it: to print them apart, export and split, or use two gears without Pair. A worm's wheel in a pair is three quarters of the worm's pitch diameter wide; a wheel's worm is as long as the engaged length plus two pitches.

### What these do not do

- Globoid worms, profile shift and belts are not built. Spiral bevel and hypoid gears are the [Hypoid pair](topic:gear-and-knurl#hypoid-pair) kind, not the Bevel kind. V, rope and timing belt [pulleys](topic:printed-hardware) are a Printed hardware kind.
- No torque, strength, wear or life is worked out. A printed or cut pair under load has not been tried; only that the two bodies seat in the model without overlap, with the backlash typed.

## Hypoid pair

Two gears whose shafts cross at 90 degrees but do not meet, with curved teeth: a small **pinion** and a large **wheel**. In the lab build only.

1. Add any gear, then change **Kind** to **Hypoid pair** in Properties. It starts as a pinion of 11 teeth and a wheel of 41.
2. Type the numbers. The wheel lies on the plane with its axis square to it; the pinion stands beside it on its own axis, **Shaft offset** away.
3. **This body** makes both gears (the usual), only the pinion or only the wheel. One alone stands on the plane on its own axis.

For an example: pinion 11, wheel 41, module 4, face width 22, offset 20, spiral 30, pressure angle 20 and backlash 0.1 give a ratio of 3.727, a pinion spiral angle of about 45 degrees against the wheel's 30, and two bodies whose bore axes are 20 mm apart. To check, pick the wall of each bore with [Measure](topic:measure) and read **Axis to axis**.

### What the numbers mean

| Field | Meaning |
|---|---|
| **Pinion teeth**, **Wheel teeth** | The ratio is wheel ÷ pinion. |
| **Module at wheel rim** | The wheel's pitch diameter at its outer edge is module × wheel teeth. |
| **Wheel face width** | The length of the wheel teeth. The pinion's length follows from it. |
| **Shaft offset** | The shortest distance between the two shafts. 0 gives a spiral bevel pair whose shafts meet. |
| **Wheel spiral angle** | How far the wheel tooth is slanted at its middle (0 to 45 degrees). The pinion's angle is worked out. |
| **Pinion hand**, **Offset below center** | Which way the teeth curve, and which side of the wheel's axis the pinion passes. Left hand below center, or right hand above, gives the pinion the larger spiral angle (and the larger diameter). The other two combinations give it the smaller one. |
| **Pressure angle** | The slant of the straight sides of the wheel tooth. |
| **Backlash** | The play between the two, shared half each. |
| **Pinion bore**, **Wheel bore** | Round shaft holes, 10 and 30 to start; 0 is none. No D or splined bore on this kind. |

Under the properties you read the ratio, the offset, both spiral angles, both pitch cone angles, the mean cone distances, the outer diameters and the **smallest gap between the flanks**, measured at 48 positions over one tooth. It should be between 0 and about the backlash. It is measured on the flank surfaces to about 0.005 module.

### How the pinion is found from the wheel

The wheel teeth are fixed first: each slot follows a circular arc round the wheel's pitch cone and has straight sides. The pinion is then **shaped from the wheel**: turn both at the ratio and keep, on the pinion, exactly what the wheel tooth never passes through. So the two run together. Where the tip of a wheel tooth takes out part of the pinion flank near its root (an **undercut**, common with few pinion teeth), a warning says so.

### What is refused

With the reason in words: an offset over 40 percent of the wheel's mean pitch radius; fewer than 5 pinion teeth or 20 wheel teeth; a ratio under 1.5; a spiral angle outside 0 to 45 degrees; a face width over 19 percent of the wheel diameter; pinion teeth that come to a point; a bore too large; and numbers for which no pair exists.

### What it does not do

Tooth strength, wear, life and the contact pattern are **not** worked out. The two gears touch along a line with no crowning, so a real pair is sensitive to how accurately it is mounted. No cutter or machine settings are given. With Exact Solids on, the part is built by the mesh kernel, and the app says so. A part with a hypoid pair saves as file version 211; an older PartCraft says the file is newer.

## Ratchet wheel

A ratchet wheel has saw teeth: a **pawl** (a small hinged finger) lets the wheel turn one way and stops it the other. In the Features group, open **More** and choose {{ui:Ratchet wheel}} under Gears and knurl, or change the **Kind** of a gear to it. It starts as outside diameter 40, 16 teeth, tooth depth 3, bore 6, width 8, locking clockwise. It has no module and no pressure angle.

- **Outer diameter**: across the tips of the teeth. **Teeth**: 3 to 200.
- **Tooth depth**: from the outside circle in to the root circle, at most 40 % of the outside radius, and it must leave a rim round the bore.
- **Lean of the steep face**: how far the steep face leans from the radius, -10 to 30 degrees. 0 is radial. A positive lean undercuts the face, so the pawl is pulled into the tooth.
- **Tip flat**: a small flat (along the outside circle) left on each tip so it prints. **Root rounding radius**: the rounding at the bottom of each tooth; if it does not fit, it is cut down and you are told.
- **Locks**: which way the pawl **holds** the wheel, **clockwise** or **counter-clockwise**, seen from the front of the plane it stands on (from above on the top plane). The wheel turns freely the other way. Tooth 0 is on the plane's first axis.
- **Bore**, shape, flat and clearance are the same as on a spur gear.

Under the properties you read the pitch at the tips (the distance round the outside circle from one tip to the next) and the angle one click turns (360 degrees divided by the teeth). Add, Cut, Intersect and New body work as for the other gears. With Exact Solids on, the wheel is built as an exact body: the steep faces and backs are flat faces, the tips, root rounds and bore are round faces, and Export STEP writes planes and cylinders. Its volume is the exact one, a little different from the faceted wheel's at the default Curves setting. A pattern, a mirror, a fillet on the rounded tooth edges or a wheel in a part of several bodies that Exact Solids cannot take is built by the mesh kernel, and you are told why. A fillet that names one tooth face is lost if you switch Exact Solids off, because the mesh kernel has one tooth surface; a fillet on the bore edge carries over.

**The pawl** is not made for you: draw it yourself with a sketch and Extrude. Give it a tip that fits into the gap between two teeth and rests flat on the steep face, and put its pivot outside the wheel, so that the free direction lifts it over the back of each tooth and the other direction pushes it deeper in. A light spring or its own weight keeps it in the teeth. No strength or wear is worked out.

## Face coupling: two discs that lock at every tooth

Choose **Gear**, then the kind **Face coupling**, for an adjustable hinge or an indexing knob: a disc with V teeth running out from the center. Two of them, one turned over, lock together at every tooth step.

1. Type the **Teeth** (6 to 360), the **Outer diameter** and the **Inner diameter of the teeth**, the **Tooth angle** (the V across one tooth, 40 to 120 degrees, 60 to start), the **Base thickness** and the **Bore**. A bore must be smaller than the inner diameter.
2. Under the properties you read the **indexing step** (360 ÷ teeth), the tooth height at the outside and at the inside, and the pitch at each diameter. All the teeth run out from one point on the axis, so a tooth is taller the further out it is: with 24 teeth, outer 40 and inner 20 the outside height is twice the inside height (4.53 mm against 2.27 mm at a 60 degree angle) and the pitch at the outside is π × 40 ÷ 24 = 5.24 mm.
3. **Crest flat** and **Root flat** flatten the tops and bottoms of the teeth (typed at the outer diameter; they grow in proportion to the radius). If the two together leave no flank, PartCraft says so and builds nothing until you change them.
4. **Clearance** draws each flank back so a tooth is thinner by twice that, for a printed pair that has to turn into place. With sharp teeth it also cuts the points off, and the app says so.
5. Tick **Mating half** for the second disc. It is the same coupling with the crest and root flats swapped and turned half a pitch. On the mesh kernel a part is one solid, so the second disc is built in place of the first, not beside it: make the mating half, save or export it, then turn it over and set it on the first. Seated, the two together are the thickness shown under the properties, base to base. Turned by a whole tooth step they still seat; turned by half a step the crests meet crests.

As a boss it stands on the picked face or plane; with **Cut** it cuts the tooth form into the plate.

### What it does not do

No torque, load or fit class is worked out. Curved teeth and a clamping bolt pattern are not built. A printed pair has not been checked, and with Exact Solids on a part with any gear but the ratchet wheel is built by the mesh kernel as a whole.

## Standard spur gears

{{ui:New from a standard part}} (File) now lists the **Spur gear** (ISO 54 modules, ISO 53 basic rack): a Gear feature on the top plane, 20 teeth, a face width of 10 modules and a bore about a third of the root, with one configuration per module. See [Standard parts](topic:standard-parts).

## Knurl

{{ui:Knurl}} (Features, More) cuts grooves round a picked shaft.

1. Choose {{ui:Knurl}}, click the round face (the outside of a shaft), then {{ui:Done picking}}.
2. Choose **Straight** (along the axis) or **Diamond** (two sets of grooves crossing at the **Diamond angle** from the axis), and type the **Pitch**, the **Groove depth** and, if you want one, an **End chamfer**.

The grooves are V-shaped with their crests at the shaft's own diameter. Their count is **round(π × diameter ÷ pitch)**, so they fit the circumference evenly: the pitch actually cut is shown under the properties. The end chamfer is a 45 degree lead-in at each open end of the face (a face that ends at a shoulder gets none, and the app says so). The shaft is a facet mesh, so each crest carries a small flat that depends on the Curves setting. A diamond knurl has far more triangles than a straight one and takes longer to build. A knurl on an inside (bore) face is refused.
