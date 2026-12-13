---
title: Lip and groove: two halves of a case that find each other
summary: Put a locating lip on the flat rim of one half of a case and the matching groove in the rim of the other, with a gap between them.
section: tasks
order: 64
keywords: lip, groove, lip and groove, rim, enclosure, case, housing, halves, seam, locating, step joint, tongue, fit, gap, clearance, taper, draft, chamfer, boss, rib, handheld, mould, print
---

**Lip and groove** works on a part you have already modelled. One half of the case gets a **lip** standing on its rim, the other a **groove** cut into its rim, so the halves find each other and the seam is hidden behind the lip.

## Worked example: the two halves of a small case

You can repeat this in the lab build. The ribbon names are those of the PRO-cad1 Ribbon layout.

### Make the first half

1. In a new part choose {{ui:Box}} (**Features** tab, Ready shapes group). Type Length 80, Width 50, Height 20.
2. Click the top face of the box and choose {{ui:Shell}}. Type 2.4 in **Wall (mm)**. The box is now open at the top.
3. Click the rim, the narrow face round the opening, and choose {{ui:Lip and groove}} (**Features** tab, Box and lid group). A lip 1.2 wide and 1.5 high stands on the inner side, and Properties says that 1.2 mm of rim is left outside it.

### Carry the sizes to the other half

4. In Properties choose {{ui:Copy sizes}}.
5. Save the part, start a new one and make the same shelled box.
6. Click its rim and choose {{ui:Lip and groove}}. Set **Make** to Groove, then choose {{ui:Paste sizes}}. Properties says the groove is cut 1.6 mm wide and 1.7 mm deep, and that 1 mm of rim is left outside it.

## Add one

1. Click the flat rim face of a hollow part: the narrow face all round the opening.
2. Choose {{ui:Lip and groove}} under **More** in the Features group (in the ribbon: the **Features** tab, Box and lid group).
3. In Properties choose **Make** (Lip or Groove) and the sizes.

The outline follows the rim, rounded corners and all, and follows it again when the part changes.

| Setting | What it does |
|---|---|
| **Side** | **Inner**: along the opening. **Outer**: along the outside. **Middle**: centred on the middle of an even wall (on an uneven one, the middle of its narrowest place) |
| **Width** | How wide the lip is. It cannot be more than the wall at its narrowest |
| **Height** (lip), **Depth** (groove) | How far the lip stands up. The groove is cut this deep plus the gap |
| **Fit**, **Gap per side** | **Tight** 0.1 mm, **Normal** 0.2 mm, **Loose** 0.4 mm, or a value you type. Only the groove is cut with it; a lip is built to its width and height whatever the gap says |
| **Taper (°)** | 0 to 10. The sides of the lip lean in toward its end, and the groove's sides lean the same way |
| **Chamfer** | A 45 degree bevel on the leading edges of the lip. A groove has none |

The numbers it starts with (width 1.2, height 1.5) are plain starting values, not from a standard. What fits depends on your material and your printer or mould, so try a short test piece first.

## The pair

Give both halves the **same side, width, height and taper**: the lip then goes into the groove with the gap beside it and under it, and the two rims meet. {{ui:Copy sizes}} on one half and {{ui:Paste sizes}} on the other carries side, width, height, gap, taper and chamfer across, also between two browser tabs. The choice of lip or groove is not pasted.

On the **inner** or **outer** side the groove is open on that side, so it is a step in the wall: the cut is the width plus twice the gap, and one gap of it lies past the wall face. With width 1.2 and a 0.2 gap the cut is 1.6 wide and the step in the wall is 1.4. On the **middle** side it is a groove with wall on both sides.

Under the sizes Properties shows the narrowest wall found at the rim and how much rim is left beside the lip or groove. Round corners are drawn as flat facets, so a wall there can measure a few thousandths of a millimetre less than typed.

## When it is refused

The part stays as it was and the feature says why:

- the face is not flat, or is not a ring around exactly one opening;
- the width is more than the wall;
- a groove would leave less than 0.4 mm of wall on a side that has wall;
- a groove is deeper than the wall is tall under the rim (if that height cannot be found you get a warning instead);
- the taper and chamfer leave no width at the end;
- at a tight inside corner the band would run into itself.

## Parameters, scripts and files

Width, height, gap, taper and chamfer take [parameters and equations](topic:parameters). A script writes the feature as a `lipgroove` statement. Saving a part with this feature writes a newer file version, which older versions of PartCraft refuse with a message. The Exact Solids setting does not build this feature: the part is built by the standard kernel as a whole and shown as a fallback.

## Bosses and ribs

A screw boss with a hole and a rounded root is the **standoff** of [Printed hardware](topic:printed-hardware), put onto a face. Stiffening ribs are the standoff's **Ribs**, or [Rib](topic:rib) elsewhere. A part's [Wall rule](topic:part-properties) can give a new lip or groove its gap.

Lip and groove makes no claim about strength or sealing. See also [Box and lid](topic:box-and-lid), which makes a box and its lid as a pair, and [Printing in 3D](topic:print-3d).
