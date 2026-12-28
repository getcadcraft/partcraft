---
title: Bend test
summary: Check a clamped strip before you load it, see the bend to expect, and work out how stiff your material is from the bend you measure.
section: tasks
order: 118
keywords: bend test, bendtest, cantilever, strip, deflection, bend, stiffness, modulus, Young's modulus, E, measure material, clamp, weight, load, own material, flexural, test setup
---

Hold one end of a flat strip in a clamp, hang a weight on the free end and measure how far the end goes down. From that bend, the strip's sizes and the weight, PartCraft works out the stiffness (E) of your material. It is available in the lab build.

## Open it

- Open {{ui:My materials}} (in the Properties panel, next to **Material**, press {{ui:My materials…}}), open a card and press {{ui:Find the stiffness from a bend test}}. A new card must be saved first.
- Or open the command search ({{key:Ctrl+K}}) and type BENDTEST. The part's material is picked for you; you can pick a card of yours, a built-in material or none.

## The set-up

Type the strip's **width** and **thickness**, the **free length** from the edge of the clamp to the weight, the **clamped length** and the **load**. Sizes are in the part's units. A load can be a mass (g, kg, lb) or a force (N, lbf); the boxes start with a 30 mm clamped length and a 50 g load (0.1 lb for a part in inches). A mass is turned into a force with standard gravity, 9.80665 m/s².

The window draws the set-up, shows the **expected bend**, the largest stress and strain at the clamp and how much the strip sags from its own weight, and lists the checks:

| Check | Default limit | If it is not met |
|---|---|---|
| Free length against thickness | at least 15 times | The clamp's give and shear count: the stiffness comes out too low |
| Width against thickness | at most 10 times | The strip bends like a plate: the stiffness comes out too high |
| Stress against the elastic limit | at most 50 % | The strip may stay bent |
| Bend against free length | at most 10 % | The simple formula holds only for a small bend |
| Clamped length against thickness | at least 5 times | The clamped end tilts: the stiffness comes out too low |
| Sag from own weight against the bend | at most 25 % | The load does too little of the bending |
| Bend big enough to read | at least 0.5 mm | The movement is lost in the reading |

A check that the material has no value for (no elastic limit, no stiffness) says **Not checked** and why. These limits are common practice, not a standard: open {{ui:Limits}} to change them or reset them. A changed limit is kept in this browser.

## Measure and save

1. Clamp the strip flat and level. Read where the free end is.
2. Hang the weight and read it again.
3. Type the difference in {{ui:Bend you measured}}. The strip's own sag is in both readings, so it drops out.

The stiffness appears, with how far it is from the value listed for the material. {{ui:Save to my material}} writes it to your card (to the value your studies use, when the card has two) and notes the test, with its sizes and load, in that value's **Source** box. A built-in material cannot be changed: copy it in {{ui:My materials}} and test the copy. You can still save when a check is not passed; the note in the **Source** box then says how many were not.

## Worked example

The measured bend here is made up to show the steps; use your own reading.

1. In {{ui:My materials}}, pick PLA under the built-in materials, press {{ui:Copy from built-in}}, name the card **Strip PLA** and press {{ui:Save card}}. Then press {{ui:Find the stiffness from a bend test}}.
2. Type a width of **20**, a thickness of **3** and a free length of **120** mm. Leave the clamped length at 30 mm and the load at 50 g. All seven checks pass and the expected bend is **1.743 mm**.
3. In {{ui:Bend you measured}} type **2**. The stiffness is **3138 MPa**, 12.8 % lower than the 3600 MPa listed for PLA.
4. Press {{ui:Save to my material}}. The card now has your figure, with the test noted as its source.

To see a check fail, make the free length 30 mm: the strip is then only 10 times as long as it is thick.

## The formulas

The textbook beam fixed at one end with a load at the free end: the bend is P L³ / (3 E I), the second moment of area I = width × thickness³ / 12, the largest stress 6 P L / (width × thickness²), and the sag from own weight w L⁴ / (8 E I). E from a measured bend is the first formula turned round.

:::note
This is a simple test of the stiffness in bending along a flat rectangular strip, with the reading errors of your ruler. It is not a certified material test. A 3D-printed strip can be stiffer lengthwise than across its layers: test it the way your part is loaded. A designer is responsible for confirming values.
:::

An assistant can run the same check with the tool `bend_test_check`.

See also [Your own materials](topic:own-materials) and [Simulation](topic:simulation).
