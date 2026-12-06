---
title: Gears and knurl: toothed gears from a module and a tooth count
summary: The Gear feature makes a real toothed solid from typed numbers: spur, helical, herringbone, ring (internal) gears and straight racks, with involute teeth from the module, tooth count and pressure angle. Knurl cuts straight or diamond grooves round a shaft. Bevel, worm, hypoid and cycloidal gears are not built.
section: tasks
order: 66
keywords: gear, spur gear, helical, herringbone, ring gear, internal gear, rack, involute, module, teeth, pressure angle, backlash, knurl, knurling, diamond knurl, grip, pitch
---

A **gear** here is a feature in the history, like Extrude: you type a module and a tooth count and PartCraft builds the toothed solid. This page shows a pair of meshing gears and a knurled shaft first, then every setting. In the lab build only.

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

### What it does not do

- The flanks are facets exactly on the involute: how many follows the **Curves** setting, so a volume is a little under the exact one. No strength, wear or life of a gear is worked out; the numbers are geometry only.
- Bevel, crown, worm, hypoid and cycloidal gears, belts and pulleys, and profile shift are not built. A ring gear is a spur gear (no helix).
- With Exact Solids on, a part with a gear is built by the mesh kernel as a whole, and the app says so.

## Face coupling: two discs that lock at every tooth

Choose **Gear**, then the kind **Face coupling**, for an adjustable hinge or an indexing knob: a disc with V teeth running out from the center. Two of them, one turned over, lock together at every tooth step.

1. Type the **Teeth** (6 to 360), the **Outer diameter** and the **Inner diameter of the teeth**, the **Tooth angle** (the V across one tooth, 40 to 120 degrees, 60 to start), the **Base thickness** and the **Bore**. A bore must be smaller than the inner diameter.
2. Under the properties you read the **indexing step** (360 ÷ teeth), the tooth height at the outside and at the inside, and the pitch at each diameter. All the teeth run out from one point on the axis, so a tooth is taller the further out it is: with 24 teeth, outer 40 and inner 20 the outside height is twice the inside height (4.53 mm against 2.27 mm at a 60 degree angle) and the pitch at the outside is π × 40 ÷ 24 = 5.24 mm.
3. **Crest flat** and **Root flat** flatten the tops and bottoms of the teeth (typed at the outer diameter; they grow in proportion to the radius). If the two together leave no flank, PartCraft says so and builds nothing until you change them.
4. **Clearance** draws each flank back so a tooth is thinner by twice that, for a printed pair that has to turn into place. With sharp teeth it also cuts the points off, and the app says so.
5. Tick **Mating half** for the second disc. It is the same coupling with the crest and root flats swapped and turned half a pitch. On the mesh kernel a part is one solid, so the second disc is built in place of the first, not beside it: make the mating half, save or export it, then turn it over and set it on the first. Seated, the two together are the thickness shown under the properties, base to base. Turned by a whole tooth step they still seat; turned by half a step the crests meet crests.

As a boss it stands on the picked face or plane; with **Cut** it cuts the tooth form into the plate.

### What it does not do

No torque, load or fit class is worked out. Curved teeth and a clamping bolt pattern are not built. A printed pair has not been checked, and with Exact Solids on the part is built by the mesh kernel as a whole, as with the other gears.

## Standard spur gears

{{ui:New from a standard part}} (File) now lists the **Spur gear** (ISO 54 modules, ISO 53 basic rack): a Gear feature on the top plane, 20 teeth, a face width of 10 modules and a bore about a third of the root, with one configuration per module. See [Standard parts](topic:standard-parts).

## Knurl

{{ui:Knurl}} (Features, More) cuts grooves round a picked shaft.

1. Choose {{ui:Knurl}}, click the round face (the outside of a shaft), then {{ui:Done picking}}.
2. Choose **Straight** (along the axis) or **Diamond** (two sets of grooves crossing at the **Diamond angle** from the axis), and type the **Pitch**, the **Groove depth** and, if you want one, an **End chamfer**.

The grooves are V-shaped with their crests at the shaft's own diameter. Their count is **round(π × diameter ÷ pitch)**, so they fit the circumference evenly: the pitch actually cut is shown under the properties. The end chamfer is a 45 degree lead-in at each open end of the face (a face that ends at a shoulder gets none, and the app says so). The shaft is a facet mesh, so each crest carries a small flat that depends on the Curves setting. A diamond knurl has far more triangles than a straight one and takes longer to build. A knurl on an inside (bore) face is refused.
