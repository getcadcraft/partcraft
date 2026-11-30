---
title: Render a part or an assembly
summary: The Render workspace makes pictures and turntable videos of a part or an assembly, with finishes taken from the part's material, anodized and painted finishes, lighting sets, a fast engine and a path tracer.
section: tasks
order: 159
keywords: render, rendering, picture, photo, photorealistic, path tracer, ray tracing, material, appearance, finish, anodized, paint, powder coat, lighting, studio, turntable, video, animation, illustrate
---

Choose {{ui:Render}} in the {{ui:Workspace}} switcher in the toolbar, after File, Edit and View. It works on the open part, or on the open assembly. The picture is taken **from where you are looking**: turn the view first, then render. The whole model is fitted into the picture, so zooming and panning do not matter.

It uses the same renderer as ModelCraft and BimCraft. It draws the shapes the kernel in use built: with the mesh kernel PartCraft ships with, round faces are made of flat pieces, shaded smooth. The Exact Solids add-on is not needed.

## Finishes

Each part has one row under {{ui:Appearance}}. {{ui:From the material}} picks a finish from the part's material: steel, stainless, aluminum, titanium, cast iron, brass, copper, ABS, PLA, nylon, acetal, clear polycarbonate or oak. A material you typed yourself is matched by common words in its name; if nothing matches, the part is plain gray.

Or pick a finish yourself:

- **Bare metal**, including chrome plated.
- **Anodized**: clear, black, or any color.
- **Painted**: gloss, satin, matte, metallic and powder coat, in any color.
- **Plastic**, **Oak** and **Plain gray**.

A finish changes only how the part looks. It does not change the material, the mass or any calculation. The colors and shine are our own choices of how a surface looks, not measured values, so do not match real paint or anodizing by them. The finish is saved in the part file; in an assembly, in that part inside the assembly file. {{ui:Undo}} steps it back.

## Lighting

{{ui:Lighting}} has five sets: {{ui:White studio}}, {{ui:Daylight}}, {{ui:Overcast}}, {{ui:Low evening sun}} and {{ui:Dark studio}} (three lamps on a dark background). The lights stay in the same place around the camera, whatever way you turn the view, and a screw is lit like a machine frame. {{ui:Brightness (stops)}} makes the picture lighter or darker, and you can leave the ground out. {{ui:Camera}} is perspective, or parallel as in the view.

## Make a picture

Pick a {{ui:Size}}, an {{ui:Engine}} and a {{ui:Quality}}, then {{ui:Render picture}}. The picture builds up on top of the view. {{ui:Stop}} keeps what has been drawn so far. {{ui:Save PNG}} downloads it; {{ui:Close}} (or Escape) goes back to the model.

- {{ui:Fast}}: soft shadows and reflections of the sky. It leaves out the clear coat on paint and anodizing, reflections of one part in another, and light bending through clear plastic.
- {{ui:High quality (path traced)}}: traces light as it bounces. It needs a graphics card. With WebGPU it uses all of the finish. In a browser without WebGPU it uses WebGL 2, which leaves out the clear coat. Without a graphics card it can take a very long time: set a {{ui:Time limit}}.

{{ui:All render settings}} opens the full render dialog on the same model and finishes: camera lens and depth of field, denoising, picture adjustments, video queue and other render engines. Lamps and sun stay as the lighting set chose them. Pictures made in that dialog are saved from the dialog; they are not listed for Illustrate.

A section cut that is on in the view is applied to the picture; the cut faces are left open. Hidden bodies are left out. Shapes that add-ons place in the view are not rendered.

## Turntable

{{ui:Render turntable}} makes one full turn of the model in the same light, as a WebM or MP4 video, or as PNG frames in a ZIP. It uses the fast engine and is at most 1920 wide. If the browser cannot make the video you chose, you get the next kind it can. {{ui:Stop}} ends it and saves nothing.

## Use a picture in a manual

Pictures from {{ui:Render picture}} are kept (the newest eight) until you close the page. In [Illustrate](topic:illustrate), open a manual and click {{ui:Rendered picture}} among the annotation tools in the panel on the right. Put the picture in a corner of the view or over all of it. It is then saved inside the manual file and appears in the manual's exports. A large picture is made smaller to fit in the manual.
