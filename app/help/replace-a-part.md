---
title: Replace a part in an assembly
summary: Put a new version of a bracket in the place of the old one, see before you agree which joints hold, which move and which need a new place, and mend the one that lost its hole.
section: tasks
order: 112
keywords: replace part, replace component, swap a part, substitute, new version of a part, redesigned bracket, supplier change, keep joints, pick a new place, needs a new place
---

{{ui:Replace part…}} puts another part in the place of one in an assembly and keeps the joints that still fit. This walkthrough replaces a bracket with a new version in which one hole has moved a little and the other was drilled again somewhere else. The rules and limits are in [Build an assembly with joints](topic:build-assembly#replace-a-part-with-another).

## Make the parts

Save each part with {{ui:Save}} after drawing it. To name a part, click empty space and type its **Name** in the right panel.

1. **Base:** on the Top plane draw a 100 × 60 mm rectangle with {{ui:Rectangle from center}}, centered on the origin, and extrude it 10 mm.
2. **Pin:** on the Top plane draw a 6 mm circle centered on the origin and extrude it 20 mm.
3. **Bracket:** on the Top plane draw a 60 × 40 mm rectangle the same way and extrude it 8 mm. Sketch on its top face, place one {{ui:Point}} about 20 mm left of the middle and choose {{ui:Hole}} (6 mm, through all). Do the same again about 20 mm right of the middle, so that you have **Hole1** and **Hole2**.

## Put them together

1. Open **Base** and choose {{ui:Assembly}}. Choose {{ui:Insert}} and pick the Bracket file, then {{ui:Insert}} again for the Pin file.
2. Press {{key:J}}, click the top face of the base, turn the view and click the underside of the bracket. In the joint, set **Center on** for the bracket's side to "Hole1, hole 1".
3. Press {{key:J}} again, click the top face of the bracket, then one end of the pin. Set **Center on** for the bracket's side to "Hole2, hole 1". The pin now stands on the second hole. Choose {{ui:Save}} to keep the assembly, then {{ui:Close}}.

## Make the new version

Open the Bracket file and rename the part **Bracket B**.

1. Double-click the sketch of **Hole1** in the history, drag its point 2 or 3 mm and exit the sketch.
2. Delete **Hole2** and its sketch. Sketch on the top face again, place a point about 12 mm to one side of where the second hole was, and choose {{ui:Hole}}.
3. Choose {{ui:Save}}, which writes a second file. Then open the assembly file again.

## Replace the bracket

**Step 1.** Right-click the bracket in the list of parts (or in the view) and choose {{ui:Replace part…}}.

**Step 2.** Under **Put in its place** leave "A part file" and choose the Bracket B file. Read the preview before you agree: one joint moves with its hole (by as far as you dragged the point), and the other needs a new place because the hole it used is gone. Nothing has changed yet. Choose {{ui:Replace}}.

**Step 3.** The new bracket is in the old one's place and both joints are still in the list. Under **Joints that need a new place** in the right panel, choose {{ui:Pick a new place}}.

**Step 4.** Click the bracket's top face close to the new second hole. The hole nearest your click is taken and the pin moves to it. {{key:Mod+Z}} takes back the pick, and once more takes back the replacement.

## Where next

- To replace all copies at once, choose **Every copy** in the dialog.
- To have the list show the new name, tick **Take the name of the new part**.
- If you only want to change the part itself, {{ui:Edit part}} does that for every copy: see [Build an assembly with joints](topic:build-assembly#edit-a-part-in-place).
