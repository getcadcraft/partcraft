---
title: Check stress and deflection (Simulation)
summary: Pick a material, fix faces, add forces, pressures or the part's own weight, solve, and read von Mises stress, displacement, safety factor, reactions and natural frequencies on the model, with what the method can and cannot tell you.
section: tasks
order: 142
keywords: simulation, load case, load cases, worst case, worst of all, several loads, simulation report, study report, save report, PDF, print, web page, keep this result, kept results, compare results, side by side, difference in percent, search for the best, optimise, optimize, lightest, sensitivity, which sizes matter, which dimension matters, too heavy, rate of change, design study, FEA, live analysis, update while editing, break it, what breaks first, load factor, nonlinear, plasticity, yielding, plastic strain, bilinear, contact, contact pair, penalty, bonded, frictionless contact, CalculiX, .inp, .frd, finite element, stress, strain, von Mises, displacement, deflection, safety factor, factor of safety, yield, reaction, load, force, pressure, gravity, self weight, fixed, frictionless, support, constraint, material, steel, aluminum, titanium, ABS, PLA, nylon, natural frequency, modal, vibration, mesh, element size, tetrahedral, tetrahedra, tet mesh, voxel, mesh quality, hexahedra, hexahedral mesh, hex mesh, hex-dominant, brick, scaled Jacobian, principal stress, equivalent strain, error estimate, curved faces, holes, fillets, adaptive, adaptive refinement, automatic refinement, h-adaptive, convergence, mesh convergence, exact surface, sphere, cone, torus, spline, freeform
---

The Simulation workspace answers "will it bend or break under this load?" for the part you are modeling. It is a **linear static** study (small deflections, the material stays elastic) or a **natural frequency** study, solved on a mesh of quadratic tetrahedra that follows the part's faces (or, if you choose, of small equal cubes). It works on the named faces the mesh kernel gives the part (see [The mesh kernel](topic:solid-kernels)).

Choose **Simulation** in the **Workspace** box at the left of the toolbar. Your part is not changed; the study is saved inside the part file and every change to it can be undone.

## Set up a study

1. Press **New study** in the right panel.
2. Choose the **Material**. The panel shows its stiffness (E), Poisson's ratio, density and yield strength. The values are typical handbook figures; your supplier's certified values may differ. A card of your own is in the same list: see [Your own materials](topic:own-materials). The results then name the material, its sources and, when it has two stiffness values, the one used. To measure the stiffness of your own material, use the [Bend test](topic:bend-test).
3. Choose the **Mesh**:
   - **Tetrahedral (accurate)**, the default: 10-node tetrahedra whose outer faces lie on the part's faces, with curved edges on holes, fillets and other round faces. The nodes on flat, cylindrical, conical, spherical and toroidal faces, revolved and extruded faces and freeform (B-spline) faces sit on the exact surface; any other kind of face follows its display mesh, and the results table says how many faces did. The mesh is made finer by itself near curved faces, thin walls and sharp edges.
   - **Hexahedra (curved, hex-dominant)**, for static studies: 20-node quadratic bricks whose outer faces lie on the part's faces, so a hole or a round wall is a smooth curve and not a staircase. Every element is a hexahedron today (no tetrahedra are mixed in). PartCraft first tries a regular grid of bricks with the nodes at the surface moved onto the exact faces; a flat-sided part, or a hole whose size suits the grid, comes out as clean, nearly square bricks. When the grid cannot give clean elements (a strongly curved or thin part), each tetrahedron of the curved tetrahedral mesh is cut into four hexahedra instead, which always works and follows every curve. The results table says which method was used and how good the bricks are (see "The mesh" under the limits). Natural-frequency, heat, buckling and nonlinear studies use tetrahedra: with one of those kinds the box shows Tetrahedral.
   - **Voxel cubes (fast)**: the part filled with equal cubes. Quick, but curved faces become steps. Studies saved before the tetrahedral mesh existed keep this.
4. Leave **Element size** empty for an automatic size (about 12,000 tetrahedra, 3,000 hexahedra, or 20,000 cubes), or type one in millimeters. The panel shows about how many elements that makes before the finer spots are added. With tetrahedra, **Smaller elements on curved faces** (on by default) refines holes and fillets, where stress usually peaks.

### Refine automatically

With tetrahedra, a static or buckling study (without a thermal load), a natural-frequency study and a steady thermal study offer **Refine automatically (adaptive)**. Tick it and set:

- **Target error (%)**: solving stops when the estimated error is below it (1 % to start with).
- **Most passes**: the most solves it may run (5 to start with, at most 10).

Each pass solves, finds the elements with the largest estimated error, splits them (and as few neighbors as needed to keep the mesh whole), and solves again. New nodes on curved faces go onto the exact surface. The results then show a table and a chart with, for each pass, the elements, the unknowns, the estimated error and the peak stress (or temperature) and displacement (or heat flux), and a line saying why it stopped: the target was met, the passes ran out, the next mesh would be too big, or a pass failed (you then see the last good pass).

Read the estimate as an estimate. It (Zienkiewicz–Zhu, compared with exact answers it reads about 0.6 to 0.95 of the true error) measures the error over the **whole part**, so a peak stress at a hole or a fillet is usually still a little off when the estimate looks small: for a stress concentration, set the target under 1 % and watch the peak settle from pass to pass. At a sharp inside corner or the edge of a fixed face the true stress is infinite, so the estimate never gets there: the passes run out instead.

**Natural frequencies and buckling.** For a natural-frequency study the estimate covers every mode you asked for, each counted alike; the table and chart follow the first two frequencies. On a part with only flat faces a frequency can only go down from pass to pass (each mesh holds the one before it); curved faces also get closer to their true shape, which can move a frequency a little either way. For buckling the estimate covers the pre-stress and the buckling modes, and the table follows the load factors. Checked on a 100 × 10 × 10 mm steel bar: the first frequency settles from 812.4 to 811.9 Hz over four passes, 0.4 % under Euler–Bernoulli (which ignores shear), and the column's load factor within 0.5 % of Euler.

## Hold it and load it

Every study needs at least one support and, for stress, one load.

1. Press {{ui:Fixed}} in the toolbar. The new support is selected and waiting for faces: click the faces that are held still (click a face again to drop it). Press **Done picking** or {{key:Esc}} when finished. Blue cones mark the held faces.
2. Press {{ui:Force}} and click the faces the force acts on. In the panel type the **Total force** in newtons and choose its **Direction**: into the face, or along an axis. The force is shared over the picked faces by area. Orange arrows show it.
3. Press {{ui:Pressure}} for a pressure in MPa (N/mm²) pushing into the picked faces; a negative pressure pulls.

More kinds are in the panel's **Add** list: a **Frictionless face** (the face may slide along itself but not move away from it — use it for symmetry planes and smooth supports) and **Gravity** (the part's own weight, 9.81 m/s², in the direction you choose).

A support that leaves the part free to slide or spin is refused, saying which motion is left free.

## Solve and read the results

Press {{ui:Solve}}. The work runs in the background; **Stop** cancels it. Then:

- The part is colored by **von Mises stress**; choose **Displacement** or **Safety factor** in **Show**. The legend gives the scale.
- Point at the part to read the values under the pointer.
- Tick **Deformed shape** to see the part bent (the motion is enlarged by the **Scale**; the real one is the table's).
- The table lists the largest stress and where it is, the largest displacement, the smallest **safety factor** (yield strength ÷ von Mises stress; below 1 the material yields), the applied load and the **reactions** at the supports (they balance the load), and the mesh used.

For **natural frequencies**, choose that **Type**, set how many **Modes**, and solve. Each mode shows its frequency and shape (shapes are scaled to 1 at their largest motion).

If you change the part, the results are marked out of date: solve again.

## Several load cases in one study

A part is often loaded in more than one way, but not all at once. A **load case** is one set of loads that is solved on its own. A study holds up to 12 of them. They share the supports, the material and the mesh settings; a support for one case only is not built.

The **Load cases** list is above the loads:

- {{ui:Add case}} adds an empty case. The loads you had so far become **Case 1**.
- {{ui:Duplicate}} copies the case shown, to change one value. {{ui:Rename}} and {{ui:Delete case}} work on the case shown; the last case cannot be deleted.
- Click a case to show it. The loads below, the arrows on the part and the colors are then that case's. Choosing a case is not an undo step; adding, renaming and deleting are.

For a static stress study, {{ui:Solve}} runs every case in turn and shows which one it is on (Case 2 of 4); **Stop** works between and inside cases. The part is meshed once. With **Refine automatically**, the mesh is refined for the **first case only**, and the other cases are solved on that same mesh: put the case with the sharpest stress first.

Under **Results**, **Result of** chooses a case or **Worst of all**, and a table lists each case's largest stress, largest movement and smallest safety factor. **Worst of all** shows at every point the largest von Mises stress any one case gives, the smallest safety factor and the largest movement, and the read-out under the pointer names the case. It never adds cases together: if two loads act at the same time, put both in one case. The deformed shape and the reactions are read case by case.

A change to one case's loads marks only that case's result **out of date**; a change to a support, the material, the mesh or the part's shape affects all of them. Press {{ui:Solve}} again.

The other kinds of study (natural frequencies, heat, buckling, nonlinear, contact, flow), Live analysis, Break it and design studies use the **case shown**. The print stage's Infill from study solves every case and takes, for each element, the highest stress of any of them. The report lists every case with its loads and peaks and the worst-of-all table, and a kept result says which case it is. An assistant sets and runs cases with `study_setup` and `study_run`.

Worked example: [Check one part under two loads](topic:study-cases-walkthrough).

When two people work on the same part in Studio Live, the studies of a part travel as one item: if both change load cases at about the same time, the later change replaces the earlier one. The case shown is part of the study too, so another person's change to a case also brings up the case they were working on.

## Report: a page to print or send

Press {{ui:Save report}} under the results (static, natural-frequency, thermal, buckling, flow and nonlinear or contact studies). A page opens with the part's name, the date and the units, the material and its values, the mesh (size, element kind, counts and quality), the supports and loads in words, the key numbers, for a static study the reactions of each support group against the applied load and the estimated stress error, every warning about the result, and a picture of each result plot with its own color scale: stress, movement and safety factor; up to six mode shapes; temperature and heat flux; velocity and surface pressure.

- {{ui:Print or save as PDF}} opens the print dialog; choose "Save as PDF" there for a PDF. {{ui:Save the page}} keeps the page as one HTML file that opens in any browser.
- In Studio, or where the browser blocks new windows, the HTML file is saved instead. Open it in a browser and use the browser's Print.
- If you change a support, a load, the material, the mesh or the environment without solving again, the panel says the result is older than the study, and the report says so on its first lines and words the study as it was solved. After a change to the part's shape there is no report until you solve.
- The report covers the Simulation panel. An add-on with a panel of its own keeps its own results.
- An assistant can ask for the same page with `study_run` and `report: true` (one picture; not for nonlinear or contact studies).

## Keep results and compare them

Press {{ui:Keep this result}} and give it a name, for example "3 mm wall". Change the part or the study, solve, and keep the next one. {{ui:Compare}} then shows one column for each kept result and one for the result on screen, with the key numbers, the difference and percent from the column you choose as the base, and the pictures side by side. Each picture has its own color scale, so the same color can stand for different values. Studies of different kinds get tables of their own. {{ui:Save comparison}} writes the same table as a page.

- Kept results are saved in the part file: the name, the numbers, a few words about the study and one small picture. The full fields are not kept, so a kept result cannot be plotted on the part again.
- A part holds at most 12. A further one is refused with a message; remove one first. Nothing is dropped on its own.
- Keeping and removing are not undo steps.
- An older PartCraft opens the part but does not show the kept results, and leaves them out when it saves.

## Yielding and contact (nonlinear studies)

Two more study types go past "the material stays elastic":

- **Nonlinear (material yields)** follows the material's straight line up to its yield stress, then a flatter slope (**Slope after yield**, 1 % of E when left blank). The load goes on in **Load steps**; a step that does not settle is halved on its own. The results add **Plastic strain** to the plots and say how much of the load was carried. If a step still cannot settle, the study stops at the last good step and the ⚠ Problems panel says where: the part has run out of strength there (a collapse), or the steps are too big.
- **Contact between pieces** lets separate pieces of the part push on each other. Add a **Contact pair**, pick the faces of side A (the faces that press) with {{ui:Pick faces}}, then side B with {{ui:Pick side B faces}}. **Frictionless** pieces push, slide and separate; **bonded** pieces stay stuck. Each piece is meshed on its own, so a small gap between them is fine. Contact is a penalty method: the pieces sink into each other a little (the **penalty factor** × E ÷ element size sets how stiff the contact is). The table shows the deepest sinking in, and the Problems panel warns when it is more than 1 % of the element size: raise the factor or use smaller elements.

Both use the tetrahedral mesh. Large sliding and large rotations are not solved here. **Friction** is in the lab (0.15): set a contact pair's **Type** to **With friction** and type the **Coefficient** (0.2 to start; 0 to 2). The pair then sticks until the sideways pull on it passes the coefficient × the pressure, and slides after that. The results table says, for each friction pair, how much of the touching area is open, sticking or sliding and the largest slip, and **Show** has a **Contact state** plot (0 in no pair, 1 apart, 2 touching or sticking, 3 sliding). A load that makes the pieces slide has no steady state in a static study: the solve stops at the last load it could hold and says the joint slips; give the pieces a support that holds them sideways, or lower the load. Small sliding only: large sliding and large rotations are not solved. The CalculiX deck carries the coefficient.

### Bolt preload (0.15, in the lab)

To tighten a bolted joint, choose {{ui:Bolt preload}} in the list beside {{ui:Add}} (nonlinear and contact studies), then:

1. Click the face under the bolt head. Click near the bolt's hole: with several holes in one face, the click says which one is the bolt's. ({{ui:Pick faces}} starts picking again later.)
2. Press {{ui:Pick faces under the nut}} and click the face the nut presses on.
3. Set the **Preload** in newtons. Leave **Diameter** empty to take it from the hole (the hole is read as 1.05 × the bolt), or type it; a face without a hole needs it.

No bolt is drawn or meshed. It joins the two faces round the hole: first it is tightened until its force is the preload, then it keeps its length while the other loads go on. A load that pulls the parts apart therefore raises the tension only a little while the joint is closed, and the bolt carries all of it once the joint opens. Sideways, the bolt holds like a short steel beam (steel, E 200 000 MPa); its shank does not bear on the sides of the hole and the head carries no bending. A bolt also counts as a load, so a study with only a preload solves.

For two plates that press on each other, make them separate pieces with a very small gap (0.001 mm is enough) and add a **Contact pair** across it. The results show a **Bolts** table (preload, tension after loading, change and shear, in N) and, for each contact pair, whether it is closed or **open**. Support the parts so they cannot slide or spin on their own. A joint that lifts off needs many passes to settle, so it takes minutes on a fine mesh. Thin plates bend and lever against each other, so their bolts can carry more than the load and the pair can stay closed at its edge or near the bolt. A saved study keeps its bolts, and the CalculiX deck writes them as springs and equations in two steps.

## Save the mesh for another solver

In the lab build, {{ui:Save mesh (.bdf)}} in the panel writes the study's solid mesh and its material as NASTRAN bulk data. Loads and supports are not written, so set those up in the program that solves it. Flow studies do not have the button. See [NASTRAN mesh](topic:export-files).

## Run it in CalculiX

**Export › CalculiX deck (.inp)** (or {{ui:Save a CalculiX deck (.inp)}} in the panel) saves the study as an input deck for CalculiX, a separate program you install and run yourself: the same mesh, material, supports, loads and contact pairs, in mm, N and MPa. Run it, then **Export › CalculiX results (.frd)** reads its result file back onto the same mesh and shows the displacement (and von Mises stress when the file has stresses). If you changed the part or the element size in between, the mesh is not the same and PartCraft says so: save a new deck.

## How far to trust it

PartCraft checks its solver against hand formulas (a cantilever's tip deflection PL³/3EI within 1 %, a bar's stretch PL/AE exactly, a cantilever's first frequency within 3 %, the stress around a hole in a plate). Still, keep these limits in mind:

- **The mesh.** With tetrahedra, PartCraft checks a cantilever's deflection and bending stress (within 0.3 %), the stress at a hole in a plate (Kt, within about 1 %), a thick tube under pressure (Lamé, within 0.3 %) and the first frequency (within 0.4 %). The table shows the **mesh quality** (the smallest and largest angles between element faces; below about 10° an element is poor) and an **estimated stress error**: if it is more than a few percent, solve again with a smaller element size, or let **Refine automatically** do it. On a plate with a hole and a bar with two edge notches, automatic refinement got within 1 % of the textbook Kt with about a sixth of the unknowns that making the whole mesh finer needed. With voxel cubes, a hole or a fillet is a staircase at the cube size, so stress there is rough.
- **The hexahedral mesh.** Checked in the lab against the textbook and against tetrahedra: a cantilever's tip deflection (0.10 % high on 4,992 unknowns; tetrahedra: 0.14 % on 7,515), the peak stress at the edge of a hole in a plate (Heywood's Kt: 0.44 % low on 28,671 unknowns; tetrahedra: 2.4 % high on about 135,000) and a thick tube under pressure (Lamé: hoop stress 0.06 % high and radial movement 0.05 % high on 27,225 unknowns; tetrahedra: 0.05 % on 17,844, so there the hexahedra match but use more unknowns). The table's **Hex mesh quality** line gives the method, the smallest and mean *scaled Jacobian* (1 is a perfect cube; below about 0.1 an element is poor), the corner angles, the longest-to-shortest edge ratio and how far the farthest node sits from its exact surface. Bricks made by the grid are often 0.7 to 1; bricks made by cutting tetrahedra are 0.15 to 0.5 (corner angles from about 20° to 160°), which costs a little accuracy for the same number of unknowns, and are more of them. The element size is the brick size; the automatic size aims at about 3,000 bricks (up to twice that when tetrahedra are cut). The hexahedral mesh has one size everywhere (no automatic refinement or estimated error), and the grid method needs about three bricks across a thin wall.
- **Sharp inside corners and the edges of fixed faces have no true peak stress.** The value there keeps growing as the elements get smaller. Read stresses a little away from such places, or round the corner in the model.
- **Results to read.** Besides von Mises stress, displacement and safety factor, a tetrahedral study shows the **maximum and minimum principal stress** (tension and compression) and the **equivalent strain**. Tick **Show mesh** to see the elements.
- **Static studies are linear and elastic.** For yielding and contact use the nonlinear study types above; large deflections and fatigue are not solved. Heat, thermal stress and linear buckling are their own study types: see [Heat, thermal stress and buckling](topic:thermal-and-buckling).
- **Every material is the same in all directions.** 3D-printed plastics are weaker across their layers, often by a third or more.
- This is a lab build: check parts that matter another way.

## Update while you edit (Live)

Tick **Update while I edit** in the Solve block and the Simulation answers follow your edits. Change a dimension, a load, the material or the environment and a **quick answer** appears at once, made with elements four times larger than the study's; when you stop for a moment (a second or so) the study's own **refined answer** replaces it. The results say which one you are looking at ("Quick answer" or "Refined answer") and the element size. The quick answer is good for direction and size: on a steel cantilever it was within 1 % on deflection and about 4 % on stress of the refined one. Trust the refined one for numbers you will use. Static, natural-frequency, thermal and buckling studies work this way; Live is a view setting and is not saved in the part. A Solve you press yourself stays as it is until the next edit.

## Find out what breaks first (Break it)

For a static or buckling study, press **What breaks first?** in the **Break it** block. PartCraft scales the study's loads (forces, pressures and weight together) until the part gives way and lists, worst first, **the load factor to first yield** (the factor on today's loads at which the highest von Mises stress reaches the material's yield, with a red marker where it happens) and **the load factor to buckling** for the same supports and loads. A factor of 4.3 means the part takes 4.3 times its load before it yields; **a factor under 1 means it already gives way as loaded**, and that appears in the Problems list as an error (the weakest finding is shown as a note even when everything holds). The factors come from a linear study on tetrahedra at your element size, so they are as good as that study is: the stress at a fixed face or a sharp corner has no true peak (see below), and the yield factor will be on the cautious side there. Your assistant can run the same check with the `break_run` tool.

## Which sizes matter: Sensitivity

A bracket is too heavy: which size should give? In the **Design study** block, press **Sensitivity**. PartCraft rebuilds copies of the part with each parameter a little larger and a little smaller, and lists how much a figure changes for each unit of each parameter, strongest first. Choose the **Figure** to sort by: volume, mass, surface area, center of mass (X, Y, Z), the three principal moments, or the size in X, Y or Z (Y is up). "5000" under **Change per unit**, with volume chosen, means 1 mm more of that parameter adds 5000 mm³. **% per %** says how many percent the figure changes for 1% of the parameter.

It needs [parameters](topic:parameters) that drive sizes, and the Design study block appears once the part has a study (press **New study**); no supports or loads are needed. Your part is not changed and there is nothing to undo. **Cancel** stops and keeps the parameters already measured. **Save CSV** writes every figure for every parameter.

- Each parameter moves by 0.1% of its value, at least 0.001 mm or 0.001°, unless you type a **Step**; a count moves by 1. The figures are measured from rebuilds of the triangle mesh, so they hold near the present values and to about the mesh tolerance. A change too small to measure shows as 0.
- **Not smooth here** means the step up and the step down disagree, so there is no single rate; both are shown. **Failed on the up step** (or down) means the part did not build there, with the reason.
- A parameter that is an expression of others is not stepped; it is listed under the table.
- **Mass** uses the part's material, else the material of the study.
- Every parameter takes two rebuilds. On a part that is slow to rebuild, or with very many parameters, expect to wait.

## Search for the best

You have a bracket with three free sizes and want the lightest one whose safety factor stays over 2, without guessing a grid. In the **Design study** block choose **Parameter ranges**, set **Method** to **Search for the best**, give each parameter a **From**, a **To** and a **Start** (it begins at the part's value), pick the **Goal** (for example lowest mass), type your limits (each limit can be **at most** or **at least**), and press **Search for the best**.

PartCraft then builds one variant at a time: from the current values it tries each parameter a little up and a little down, moves to the best try that is better and breaks no limit, and makes the steps smaller when nothing is better. Rows appear as it goes, and the line chart shows the goal falling build by build (a table of the same numbers sits behind it for screen readers). It stops at **Max builds**, when the steps are very small, or when a move gains less than **Stop when the gain is under**. **Stop** keeps the rows so far. If the start breaks a limit, the search first looks for a variant that holds the limits and says so.

- It finds a nearby better variant, not always the best of all: another start can end somewhere else. Treat the result as a good candidate to check.
- **What mattered** lists, for each parameter, how much the goal changes per unit of it (measured on the nearest tries around the best) and its share of the change over its range. A line under it names the limits close to their bound at the best: those are what holds the result back.
- A parameter ticked **Whole numbers** moves in whole steps. A build that fails counts as breaking a limit, so the search never moves there.
- Only the goal, the limited figures, volume and mass are worked out, so a goal such as lowest mass with a volume limit needs no supports or loads; stress or safety figures solve each build and take longer.
- Pick a row and press **Use** to apply it to the part (one undo step). The study is saved with the part; the rows are not. An older PartCraft opens a search study as a grid of the same ranges.
- A script or your assistant gets the same figures from the `parameter_sensitivity` tool (optional parameter names and step).

## Use the result for a 3D print

In the lab: with a solved static study, **Infill from study** on the print stage places stronger infill where the stress is high.

## Related

- [Check one part under two loads](topic:study-cases-walkthrough)
- [Compare two wall thicknesses and save a report](topic:study-report-walkthrough)
- [Heat, thermal stress and buckling](topic:thermal-and-buckling)
- [Grow a shape from loads (Generative)](topic:generative-design)
- [Measure distances, angles and mass](topic:measure)
- [What is not built yet](topic:not-built-yet)
