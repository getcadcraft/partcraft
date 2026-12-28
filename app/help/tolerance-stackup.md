---
title: Tolerance stack-ups
summary: Pick a chain of faces through the parts of an assembly and see how much the gap at its end can vary, worst case and RSS, with the dimensions that matter most ranked first.
section: tasks
order: 72
keywords: turn, angle, bent chain, guaranteed range, swing, end position, effect, share, drawing dimension tie, follows the drawing, accept changes, tolerance stack-up, stackup, tolerance analysis, tolerance chain, dimension chain, loop, gap, clearance, worst case, rss, root sum square, statistical tolerancing, contributors, sensitivity, gd&t, general tolerance, iso 2768
---

A **stack-up** adds up the dimensions along a chain through several parts to see how much a result — usually a gap — can vary when each part is made anywhere inside its tolerances.

## Pick the chain

1. Open an assembly and choose {{ui:Stack-up}} in the Assembly group. A card opens over the view.
2. Choose what the chain is measured **along**: X, Y or Z of the assembly, or {{ui:The first face's normal}}.
3. Press {{ui:Pick the chain}} and click the faces the chain runs through, **in order**: start at one side of the gap, go through the parts, and end at the other side of the gap.
4. Press {{ui:Done}} or Enter. Backspace takes the last click back; Esc cancels.

Two clicks on the same part make that part's dimension (its distance along the chain). A click on another part makes an **interface** between them, where the parts meet; it has no tolerance unless you type one. The links add or take away by the way the chain runs, and they close the loop: the nominal gap is what the model shows.

You can also {{ui:Add a link}} by hand and type its nominal, its tolerance and whether it adds (+) or takes away (−).

## Give each link its tolerance

Each link has an **upper** and a **lower** deviation (for example +0.1 and −0.05). **Tolerance from** fills them in from the part:

- **General tolerance**: the part's title block Tolerance field (see [Drawing to PDF](topic:drawing-pdf)), when it reads ±0.1, +0.2/-0.1 or ISO 2768-f, -m, -c or -v (ISO 2768-1 linear tolerances, by the link's size). A part's general tolerance is used straight away when the chain is picked.
- **GD&T**: any feature control frame on the part's drawing. Position, profile and runout zones give ± half the tolerance. An orientation or form tolerance usually lies inside the size tolerance already: add it only where the chain meets the controlled surface. With Ⓜ or Ⓛ the zone is taken at its stated size; the bonus tolerance is not counted.
- **Typed**: any numbers you type.
- **Drawing dimension**: one entry for each level, upright or aligned dimension of the part's drawing that carries a plus/minus, limits or ± tolerance, for example "Drawing dimension 40 +0.1 / −0.05". Choose it and the link takes that size and tolerance, and the row says **follows the drawing**.

## Tie a link to a drawing dimension

A link on a part (made by two picks on the same part) can follow a dimension on that part's drawing. Choose the dimension under {{ui:Source}}. If the dimension's size and the link's size differ by more than 0.01 mm the size of the dimension is taken and the status line says so; if they differ by more than 10 % it also warns that the dimension may not be the one the link runs along (you chose it, so it is not refused).

- **What follows:** the size (measured by the drawing from the part as it is built in the assembly, in millimeters whatever unit the drawing shows) and the tolerance (± value, plus/minus deviations or limits). The link keeps its own sign and direction; angular tolerances are not read, and fit codes such as H7 are not read either.
- **Looking changes nothing.** When the drawing or the part has changed since the stack was saved, a line above the table says what moved ("1 link changed since this stack was saved: …") and the results use the new numbers. The stored numbers are brought up to date with your next edit of that stack, or at once, as one step for {{key:Mod+Z}}, with {{ui:Accept changes}}.
- **The dimension is gone** (deleted, or a different kind of tolerance now): the link keeps its last numbers and the row says so. Choose a source again, or type a number. **Cannot be measured** (the dimension has lost its place on the part): the tolerance follows, the size stays as stored, and the row says so.
- **Typing a number** into the size or a deviation turns the link back to Typed.
- **Not followed:** general tolerance and GD&T are copied once, as before. A part's drawing with the sheet-metal flat pattern view, or the exact-kernel test mode, does not give the size: then only the tolerance follows and the row says "tolerance follows the drawing". An older PartCraft opens a file with a tied link as a link with typed numbers.

## Read the results

- **Gap, nominal** and, when the tolerances are unequal, **Gap, mean** — +0.2/−0 and +0/−0.1 move the middle of the range.
- **Worst case**: every tolerance at its limit at once. The gap can never be outside this.
- **RSS** (root sum square): each tolerance taken as three standard deviations of a normal spread, added as the square root of the sum of their squares. Most assemblies fall well inside the worst case; this is the usual estimate for parts made in quantity.
- Give **Gap at least** and **Gap at most** to see whether the worst case always stays inside, and how many assemblies in a million RSS expects outside.
- The **#** column ranks the links by their **share** of the RSS: tighten the first ones to make the biggest difference.

{{ui:Save CSV}} writes the links, their shares and the results. The stack-ups are saved in the assembly file, and every change is one step for {{key:Mod+Z}}.

## Chains in several directions

Choose {{ui:X and Y (a 2-D chain)}} or {{ui:X, Y and Z (a 3-D chain)}} before picking and each link keeps its own direction. The results are then given along each of those directions and along the nominal gap. The **Direction / axis** fields show each link's direction as X, Y and Z: type new numbers, or press {{ui:Face}} and click a face to take its normal. A **Swing** of ± degrees turns one link about its start; it moves only that link.

## Turns that carry on down the chain

{{ui:Add turn}} puts a turn into the chain: everything **after** it is turned about the turn's axis, at the point the chain has reached. Type the angle in the Nominal column (degrees), its limits under Upper and Lower, and the axis as X, Y and Z (or press {{ui:Face}} and click a face). The directions of the links and turns after it are given **before** the turn. If a picked chain already runs round the bend as it stands in the model, give the turn an angle of 0 and only its tolerance.

For example: 100 mm ±0.1 along X, a turn of 90° ±0.5° about Z, then 200 mm ±0.1. The end is at (100, 200, 0) mm, and along X the guaranteed range is ±1.85 mm: 0.1 from the first link and about 1.75 from the turn swinging the 200 mm link.

A chain with a turn shows:

- **End position**: where the chain ends with every value nominal.
- **Guaranteed range**: no set of values inside the tolerances takes the result outside it, including a largest value that falls part way through an angle's range. The range may be a little wider than the true one; **bound slack** says by how much at most, and {{ui:Bound margin (%)}} (1 % unless you type another) sets how tight to make it. A very long chain with many turns may stop before reaching the margin: the range is still guaranteed, and the slack shown is the one reached.
- **RSS (first order)**: each input taken as three standard deviations, through its effect at the middle of the tolerances.
- For every input, its **effect** on each result (millimeters per millimeter, or per degree) and its **share** of the spread. The shares of one result add up to 100 %.

Against limits, the guaranteed range says **Always inside**, **Can fall outside**, or **Not proved inside** when only the slack crosses the limit (make the margin smaller).

"Gap" is measured along the direction of the nominal gap, not as the true distance between its two ends.

An assistant can list the stack-ups and read their results; it cannot change them. A file with a turn in a stack-up needs this PartCraft or newer.

:::note
Stack-ups do not read angular drawing dimensions (type a turn's angle and limits) or size tolerances from sketches: give those as typed tolerances or through the title block.
:::
