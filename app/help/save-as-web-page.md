---
title: Save a part as a web page with sliders
summary: One file with your part, a slider for each size you pick and STEP, 3MF and STL downloads. It opens in any browser, with no app or account.
section: tasks
order: 107
keywords: web page, html, share, send a part, slider, sliders, customizer, parametric, download, stl, 3mf, step, offline, mail, friend, configurations, interactive, viewer
---

## What you'll do

Give someone a part they can resize and download **without PartCraft**: you save one `.html` file, they open it in a browser, drag a slider, and take the STL, 3MF or STEP of what they see. It works with no internet connection and asks for nothing.

You need a part with at least one [parameter](topic:parameters) that is a plain number.

## Steps

1. Open the part. On the {{ui:Parameters}} tab, find **Configurations** and click {{ui:Web page…}}.
2. Choose {{ui:Sliders}}. For each slider (three at most) pick a parameter, its smallest and largest value and the number of steps (2 to 12). The dialog suggests half to one and a half times the parameter's value, in 5 steps.
3. Read the line below: how many parts will be built and about how big the file will be.
4. Click {{ui:Make the page}}. The parts are built one at a time and counted on the status line. {{ui:Cancel}} stops, and nothing is saved.
5. One file downloads: `<part>.html`. Put it wherever you like: mail it, put it on a drive, or place it on your own site.

With saved [configurations](topic:design-tables), choose {{ui:Configurations}} instead and tick the ones to include: the page then has a list of their names.

## What the person who opens it gets

- The part, shaded with its edges. Drag to turn, right-drag or Shift-drag to move, wheel or pinch to zoom, and {{ui:Fit}}.
- A slider for each size, with its value and unit. It works with the arrow keys too.
- The overall size and the volume of the part shown.
- {{ui:STEP}}, {{ui:3MF}} and {{ui:STL}} buttons. The file is named after the part and the values, in millimetres.

## Worked example: a block with a post

You can repeat this in the lab build in a few minutes. The page you make has two sliders, one for the length of the block and one for the height of the post.

### Make the block

1. Start a new part. On the {{ui:Parameters}} tab, add two parameters: `len` with the value `60`, and `post` with the value `30`.
2. Choose {{ui:Box}} under **Ready shapes** (in the classic layout, open **More** in the Features group). In its **Length** box type `=len` and press {{key:Enter}}.
3. Click the top face of the box, then choose {{ui:Cylinder}}. Set **Position across** and **Position along** to `0`, so the post stands in the middle, and type `=post` in **Height**.

### Make the page

1. On the {{ui:Parameters}} tab, under **Configurations**, click {{ui:Web page…}}.
2. Set the first slider to `len`, smallest `40`, largest `80`, `3` steps. Set the second to `post`, smallest `15`, largest `45`, `3` steps.
3. The dialog says 9 parts, a file of about 2.3 MB. Click {{ui:Make the page}}, and the file downloads.

### Try the file

1. Open the downloaded file in your browser. It shows the block at `len` 60 and `post` 30.
2. Drag both sliders to the right. The block is now 80 mm long, and the size line reads width 80 × depth 30 × height 65 mm.
3. Click {{ui:STL}}, {{ui:3MF}} or {{ui:STEP}} to download the part as it is shown.

## Good to know

- **The page holds built parts at the steps you chose, not every value.** The part's own value is added as a step when it lies inside the range, so five steps can give six.
- **The STEP from the page is faceted**: curved surfaces are flat triangles. For an exact STEP, export from PartCraft.
- **Anyone who has the file can download the part.** Do not send it to someone who should only look.
- A position that cannot be built (for example a hole that leaves nothing) says so, and its download buttons are off. A position that builds is shown as built, even if it is not what you would want: move each slider to its ends before you send the file.
- A page holds 150 parts at most. Above about 25 MB the dialog warns you: mail and chat programs may refuse such a file.
- The shape of your part is not changed. Your choices in the dialog are saved with it, so the next time they are filled in; storing them is one step that {{key:Mod+Z}} takes back.
- Notes, materials, drawings and the history are not in the page.
