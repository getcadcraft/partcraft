---
title: Find the gap that fits your printer
summary: A worked example in the lab build. Print a small gap ladder, say which gap fitted, and give a threaded stud that gap.
section: tasks
order: 133
keywords: gap ladder, print clearance, tutorial, tolerance test, clearance test, calibration print, new printer, new filament, follow the part, 3d printing, thread fit
---

A new printer or a new filament needs its own gap between two printed parts that fit together. In this example, in the lab build, you print one small test, tell PartCraft which gap fitted, and make a threaded stud that uses it. [Get a part ready for 3D printing](topic:print-3d) describes every setting.

## Before you start

Open a part with a solid in it. For this example, sketch a circle of ⌀6 mm on the **Top** plane and extrude it 15 mm: a stud for an M6 thread.

**Check for 3D printing** is under {{ui:Export}}. In the PRO-cad1 Ribbon layout it is on the {{ui:View}} tab, in the **Export** group.

## 1. Make the ladder

1. Open {{ui:Check for 3D printing (STL or 3MF)…}} and press **Gap ladder…**.
2. Keep the usual settings: 8 holes and 8 slots, gaps 0.05 to 0.40 mm, for an 8 mm pin. The window says how much of the bed the print takes (94.4 × 43.4 mm).
3. Press **Download 3MF** (or **Download STL**).

## 2. Print it and try the fit

Print the file with the printer, material and settings you will use for the real part. It holds a plate with each gap in raised numbers, a loose pin and a loose tab.

Push the pin and the tab into the holes and slots from the top face. Find the smallest gap where both slide in without play. The gap is **per side**: at 0.20 the hole is 8.40 mm across.

## 3. Say which gap fitted

After the download the window asks **Which gap fitted?** If you have closed it, open **Gap ladder…** again.

1. Choose the gap under **Gap that fitted**. This example uses 0.20 mm: use the one your print gave.
2. Type a name for the **Printer** and the **Material**.
3. Press **Remember this gap**.

The gap is listed under **Remembered gaps**. The list is kept in this browser only. **Save to a file…** and **Read from a file…** move it to another computer.

## 4. Give the part its Print clearance

1. Close the window and open **Check for 3D printing** again.
2. Under **Print clearance of this part**, press **Use 0.20 mm (your printer, your material)**.

This changes the part, as one Undo step: modeled threads that follow the part are rebuilt, new threads start with the gap, and **Split for printing** starts from it. Nothing is applied until you press the button or type a number.

## 5. Add a thread that follows it

1. Click the round face of the stud and choose {{ui:Thread}}. In the PRO-cad1 Ribbon layout it is in the menu of the **Boss and base** group on the {{ui:Features}} tab.
2. Tick **Modeled**.

**Clearance (mm)** reads 0.2 and **Follow the part** is ticked. With another printer or filament, change the part's Print clearance and the thread is rebuilt. If you type a number on the thread, it keeps that number and **Follow the part** is unticked.

The printer and material names come from your lists (Settings › PartCraft › **Printers and print materials**): if the part has a printer and material chosen in {{ui:Check for 3D printing}}, the ladder opens with them filled in, and the lists' names are offered as you type. A gap you saved before the lists existed, under a name you typed, still shows and still works. See [Get a part ready for 3D printing](topic:print-3d).

## If something differs

- **No gap fits**, even the largest: make another ladder with a larger **Largest gap**. A ladder has 12 steps at most.
- **The window says the ladder does not fit the bed**: use fewer steps or a smaller pin.
- **Holes follow only when ticked**: a hole with **Follow the part's Print clearance** ticked is built larger by twice the gap (a 6 mm hole and a 0.20 gap is made 6.40 mm), and so are modeled threads that follow the part and the joints of **Split for printing**. Holes made before this are not ticked. Slots, sheet metal holes and holes cut by a sketch (a Cut) do not follow: add the gap yourself when you size them.
- **With Exact Solids on**, a part with a modeled thread is rebuilt on the mesh kernel, and PartCraft says so.
