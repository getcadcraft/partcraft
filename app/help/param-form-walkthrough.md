---
title: One box, several sizes (parameter form)
summary: A short walk through the parameter form in the lab: put a length and a tick box on one card, then give a placed copy in an assembly its own values.
section: tasks
order: 202
keywords: parameter form, walkthrough, tutorial, tick box, checkbox, assembly, placed part, copy, different sizes, configurator, slider
---

## What you will do

You will give a small box a form with a length slider and a tick box for its hole, then place the box twice in an assembly and change only the second copy. The parameter form is in the lab (0.16). For every rule in one place, see [A parameter form](topic:param-form).

## 1. Make the box

1. Make a block 40 × 20 × 10 mm (see [Get started](topic:getting-started)) and drill a 6 mm hole through its top face.
2. Open the {{ui:Parameters}} tab. Add `len` with the value 40.
3. Type `=len` into the 40 mm dimension of the block's sketch.

## 2. Set up the form

1. On the {{ui:Parameters}} tab, click {{ui:Form}}, then {{ui:Set up}}.
2. In {{ui:Add a parameter...}} pick `len`. Give it the {{ui:Label}} Length, {{ui:From}} 20, {{ui:To}} 100 and {{ui:Step}} 5.
3. Click {{ui:Add tick box}}. Type `holes` as the {{ui:Variable name}} and Hole as the label.
4. Click {{ui:Done}}.

## 3. Let the tick box switch the hole

1. Pick the hole in the history.
2. Under the tick box on the card, click {{ui:Use in Build when}}. Type `holes` and press {{key:Enter}}.

The variable starts at 0, so the hole is left out. Tick {{ui:Hole}} and it comes back. Untick it again before you go on.

## 4. Place two copies and change one

1. Choose {{ui:Assembly}}, then {{ui:Add a copy}}.
2. Select the second copy. Its form shows with that copy's properties (the {{ui:Part}} panel on the left in the ribbon layout). Change the values there, not on the card of the {{ui:Parameters}} tab, which is the part's own form.
3. Drag {{ui:Length}} to 80 and tick {{ui:Hole}}.

Only the second copy changes. The first stays 40 long with no hole, and the part itself is not changed.

## Good to know

- Copies set to the same values share one build, and the parts list shows each set of values on its own line.
- {{ui:Reset}} on a placed copy goes back to the part's own values.
- Each change is one {{key:Mod+Z}} step.
