---
title: Checks on the part
summary: Checks an assistant records about the part, such as "the block is 40 mm wide"; each stays with the part and shows as Holds, Out of date or Broken in the Checks card.
section: tasks
order: 127
keywords: check, checks, claim, verify, holds, out of date, stale, broken, assistant, measure, limit, tolerance, distance, angle, volume, mass, clash, re-check
---

A **check** is something measurable that an assistant said about the part, kept with the part so it can be tested again: "the block is 40 mm wide", "the hole is 4 mm in radius", "the part weighs under 120 g". Nothing the assistant said earlier can go wrong without showing here.

## Open the card

Choose {{ui:Checks card}} in the **View** group's {{ui:Views}} menu. Each check shows a state as a word and a color, what it is on ("Face of Extrude1"), the value found and the limit, who recorded it and when.

| State | Meaning |
|---|---|
| **Holds** (green) | It was measured and met its limit, and the part has not changed since |
| **Out of date** (amber) | The part changed since it was measured, so nobody knows whether it still holds |
| **Broken** (red) | It was measured and did not meet its limit, or it could not be measured (a face that is gone, no material for a mass, no solid). The reason is under it |

A check that does not hold is never stored as holds: when in doubt it fails. Broken checks are also counted in the Problems list.

## Check again

{{ui:Check again}} measures every check on the part as it is now, and writes Holds or Broken. Click a check to light up the faces or edges it is about. The small × deletes one. Recording, checking again and deleting are one undo step each and never rebuild the part. After you undo a change to the part, the checks show Out of date until you check again.

Tick {{ui:Check again after every change}} to measure all checks each time the part is rebuilt: a change that breaks one shows Broken at once. The tick is saved in the part file. It makes each rebuild do more work, so a large part with many checks rebuilds more slowly.

## What a check can measure

The distance between two faces, edges or points; the angle between two; a size of one (length, radius, diameter, area); the volume; the mass (the part needs a material); the overall size along x, y or z; and, for a part placed in an assembly, no clashes. A limit is a value with a tolerance (0.001 by default), a minimum, a maximum, or both. Faces and edges are followed by their stable names, the same ones the notes use, so a check on a face finds it again after a rebuild. If the face is gone the check is Broken with "The face is not there any more."

Values come from the same measuring as the Measure tool and Mass properties: curved faces are measured on their facets, so those numbers are close, not exact. Values and limits are in millimeters, degrees, mm², mm³ and grams.

## Files

Checks are saved in the part file, in an extra key that older versions of PartCraft ignore: they open the part without its checks, and a save there drops them. A check of "no clashes" needs the part placed in an assembly and reads Broken on a part alone.

For the assistant's side see [Use PartCraft with an AI assistant](topic:use-with-ai-assistants).
