---
title: Render a part or an assembly
summary: The Render workspace makes pictures, turntable videos and looping GIFs of a part or an assembly, with finishes taken from the part's material, anodized and painted finishes, lighting sets, sky pictures, lamps of your own, a fast engine and a path tracer.
section: tasks
order: 159
keywords: render, rendering, picture, photo, photorealistic, path tracer, ray tracing, material, appearance, finish, anodized, paint, powder coat, lighting, studio, sky, HDRI, panorama, environment, lamp, light, turntable, video, animation, gif, looping, illustrate
---

Choose {{ui:Render}} in the {{ui:Workspace}} switcher in the toolbar, after File, Edit and View. It works on the open part, or on the open assembly. The picture is taken **from where you are looking**: turn the view first, then render. How the model is fitted into the picture is the {{ui:Frame}} choice (see below), so zooming and panning do not matter.

It uses the same renderer as ModelCraft and BimCraft. It draws the shapes the kernel in use built: with the mesh kernel PartCraft ships with, round faces are made of flat pieces, shaded smooth. The Exact Solids add-on is not needed.

## Finishes

Each part has one row under {{ui:Appearance}}. {{ui:From the material}} picks a finish from the part's material: steel, stainless, aluminum, titanium, cast iron, brass, copper, ABS, PLA, nylon, acetal, clear polycarbonate or oak. A material you typed yourself is matched by common words in its name; if nothing matches, the part is plain gray.

Or pick a finish yourself:

- **Bare metal**, including chrome plated.
- **Anodized**: clear, black, or any color.
- **Painted**: gloss, satin, matte, metallic and powder coat, in any color.
- **Plastic**, **Oak** and **Plain gray**.
- **Glowing**, in any color: the surface shines as a light of its own. A {{ui:Glow brightness (cd/m²)}} field appears (10 to 100,000; 1,500 to start). In the high-quality render the part lights the ground and anything near it in its color, and twice the number lights them about twice as much; the fast render shows it bright and lights nothing else, and a line under the field says so.

A finish changes only how the part looks. It does not change the material, the mass or any calculation. The colors and shine are our own choices of how a surface looks, not measured values, so do not match real paint or anodizing by them. The finish is saved in the part file; in an assembly, in that part inside the assembly file. {{ui:Undo}} steps it back.

## Lighting

{{ui:Lighting}} has five ready sets: {{ui:White studio}}, {{ui:Daylight}}, {{ui:Overcast}}, {{ui:Low evening sun}} and {{ui:Dark studio}} (three lamps on a dark background). The lights stay in the same place around the camera, whatever way you turn the view, and a screw is lit like a machine frame. {{ui:Brightness (stops)}} makes the picture lighter or darker, and you can leave the ground out. {{ui:Camera}} is perspective, or parallel as in the view.

In {{ui:Dark studio}} the ground is dark and slightly shiny, close to the dark background, so the model's soft contact shadow still shows on it. The other lighting sets keep their light ground. The same ground is drawn by both engines.

### Sky pictures (0.15)

A sky picture surrounds the part with light from every direction, and the part's shiny faces reflect it. Under {{ui:Lighting}} choose {{ui:Soft boxes}} (a photo studio with soft lamps), {{ui:Clear sky}}, {{ui:Overcast sky}} or {{ui:Sunset}}. These four are computed by PartCraft; they are our own choice of how such a place looks, not measured light.

{{ui:Sky pictures need High quality}}: choose {{ui:High quality}} as the {{ui:Engine}}. The sky then lights the part and shows in its reflections, and behind it where the ground does not cover it (turn {{ui:Ground under the model}} off, or look from lower down, to see more of it). With {{ui:Fast}}, and in a turntable, the ready set you chose last lights the picture instead, and the panel says so.

- {{ui:Turn the sky (°)}} turns the whole surrounding, so highlights and reflections move. The sky otherwise stays in the same place around the camera.
- {{ui:Your sky picture}}: click {{ui:Choose a sky picture…}} and pick a panorama in the .hdr or .exr format, twice as wide as it is high (up to 256 MB). PartCraft holds it until you close the page. After a reload, choose it again; a saved lighting keeps only its file name, not the picture.

A sky picture brings its own sun, so the lighting set's sun and lamps are not used with it. Your own lamps are added.

### A picture at the horizon

With a sky picture under {{ui:Lighting}} and High quality, {{ui:Horizon picture}} (below the sky rows) sets a picture of hills or a skyline around the part, where the sky meets the ground. Click {{ui:Choose a picture…}} and take a PNG, JPEG or WebP file (not SVG, up to 64 MB). A wide, low picture works best, for example 6000 × 500 pixels, with the sky part transparent so the sky shows through. {{ui:Turn}} says where its left edge starts around the part and {{ui:Height}} (2° to 45°) how high above the horizon it reaches; {{ui:Remove}} brings the plain horizon back.

The picture is lit like the sky and shows in reflections. The sun is a separate light, so the picture never hides it, and it does not cast shadows. Fast does not show it. PartCraft holds the picture until you close the page; after a reload choose the file again. The band is as fine as the sky is stored, so it looks soft in a close view.

## Lamps of your own (0.15)

Under {{ui:Lamps of your own}} click {{ui:Add lamp}}. Up to eight lamps are added on top of the lighting you chose, in both engines, and each one always aims at the middle of the model.

- {{ui:Shape}}: {{ui:Rectangle}} with a width and height, or {{ui:Round}} with a diameter. Larger lamps cast softer shadows.
- {{ui:Brightness (lm)}} and a color.
- {{ui:Distance}}, {{ui:Height angle (°)}} above the ground and {{ui:Angle around (°)}}.
- {{ui:Angle measured from}}: {{ui:The part}} keeps the lamp where it is on the model, whatever way you look (0° is the model's front). {{ui:The view}} keeps it in place around the camera: 0° is from where you look, 180° is behind the model. A lamp behind and above draws a bright rim along the far edges.
- Untick {{ui:Switched on}} to try the picture without a lamp, or {{ui:Remove lamp}}.

Size and distance are counted in radii of the model (1 is half the model, however big it is), so the same lamps light a screw and a machine frame alike. In a turntable the model turns while the lamps stay still.

## Saved lighting (0.15)

Type a name under {{ui:Saved lighting}} and click {{ui:Save lighting}}. It keeps the ready set, the sky and its turn, the brightness, the ground and your lamps, and appears in the {{ui:Lighting}} list under {{ui:Saved by you}}. Saving under the same name replaces it; {{ui:Delete}} removes the chosen one. Saved lighting and your lamps are kept in this browser, not in the part file. To use them on another computer, {{ui:Save to file}} and {{ui:Load from file…}} there.

## Frame

{{ui:Frame}} sets how the model is fitted into a picture:

- {{ui:Fill the picture}} (at the start): the model as seen from where you are looking is fitted to the picture with a small margin, about 5 %, in perspective and in parallel. A long model fills the picture instead of a third of it.
- {{ui:Whole model, room to turn}}: the model's whole bounding sphere is fitted, so it is smaller in the picture, but it would not be cut from any direction.

Both engines frame the same way. A turntable always uses {{ui:Whole model, room to turn}}, whatever you chose, so nothing is cut as the model turns.

## An exploded view

While the assembly shows an exploded view (chosen in the {{ui:Assembly}} view's explode panel), the Render panel offers {{ui:Render the exploded view as shown}}, on at the start. The pictures and the turntable then draw the parts where the view shows them, at the same position along the explosion as the slider has, and the framing fits the exploded model. Turn it off to draw the assembly assembled. The switch is not shown while no exploded view is on.

## Make a picture

Pick a {{ui:Size}}, an {{ui:Engine}} and a {{ui:Quality}}, then {{ui:Render picture}}. The picture builds up on top of the view. {{ui:Stop}} keeps what has been drawn so far. {{ui:Save PNG}} downloads it; {{ui:Close}} (or Escape) goes back to the model.

- {{ui:Fast}}: soft shadows and reflections of the sky. It leaves out the clear coat on paint and anodizing, reflections of one part in another, and light bending through clear plastic.
- {{ui:High quality (path traced)}}: traces light as it bounces. It needs a graphics card. With WebGPU it uses all of the finish. In a browser without WebGPU it uses WebGL 2, which leaves out the clear coat. Without a graphics card it can take a very long time: set a {{ui:Time limit}}.

{{ui:All render settings}} opens the full render dialog on the same model and finishes: camera lens and depth of field, denoising, picture adjustments, video queue and other render engines. Lamps and sun stay as chosen in this panel. Pictures made in that dialog are saved from the dialog; they are not listed for Illustrate.

A section cut that is on in the view is applied to the picture; the cut faces are left open. Hidden bodies are left out. Shapes that add-ons place in the view are not rendered.

## Keep a picture and compare, copy, and a background picture

{{ui:Keep this picture}} holds the finished picture while you change the settings and render again. After the next render {{ui:Compare}} shows the kept picture on the left and the new one on the right with a sliding divider: drag it, or use the arrow keys, to see what changed. Pictures of different sizes are compared at the new picture's shape, and the dialog says so. {{ui:Copy picture}} puts the shown picture on the clipboard (the browser may ask first).

{{ui:Background picture}}, in {{ui:All render settings}} under {{ui:Ground under the model}}, puts a photo or drawing behind the model. Choose a PNG, JPEG or WebP; it is cropped to the shape of the rendered picture, never stretched. The render's sky and ground are replaced by it, the model is drawn over it, and the shadow the model throws on the ground is kept: {{ui:Ground shadow strength}} sets how dark it falls on your picture. It works with Fast and with High quality. The picture is used by this dialog only and is not saved in the file; choose {{ui:Remove}} to go back to the sky. Glass keeps what it shows of the rendered sky, and if you switch {{ui:Ground under the model}} off there is no shadow to keep.

## Turntable

{{ui:Render turntable}} makes one full turn of the model in the same light. {{ui:File}} chooses a WebM or MP4 video, PNG frames in a ZIP, or a {{ui:Looping GIF}}. It uses the fast engine; a video or the PNG frames are at most 1920 wide. If the browser cannot make the video you chose, you get the next kind it can. {{ui:Stop}} ends it and saves nothing.

### A looping GIF

A GIF plays by itself, over and over, in most chats and forums, where a video file often waits for a click. Choose {{ui:Looping GIF}}, then:

- {{ui:GIF size}}: 320, 480 or 640 pixels on the longer side (480 at the start). It is the {{ui:Size}} of the picture made smaller to fit; a smaller size is not made larger.
- The rate is at most 15 frames a second. With 24 or 30 chosen, fewer frames are drawn, evenly around the turn, and one turn still takes the time you set.

When it is done the GIF plays on top of the view with its pixel size, frame count and file size. {{ui:Save GIF}} downloads it.

Prefer a video when the place you post it plays one: a GIF has only 256 colors, so soft shading can show steps, and the file is larger. A shorter turn or a smaller {{ui:GIF size}} makes the file smaller. The background is not transparent.

## Decals: a logo or label on a face

A decal puts a picture, such as a logo, a rating label or scale marks, on a face. It shows in the pictures from both engines, and the part's finish shows through the see-through parts of the picture. It is not part of the shape: it is not in exported STEP, STL, 3MF or glTF files and does not change mass or any calculation.

1. In {{ui:Decals}} click {{ui:Add decal…}} and choose a PNG, JPEG or SVG file. A picture with see-through parts (a PNG or SVG) works best. An SVG is drawn once, up to 4096 pixels on its long side; a larger picture is made smaller to fit.
2. Click a flat or round face in the view. The decal lands in the middle of the face, with the picture's own proportions.
3. Click {{ui:Edit}} on the decal. Type the {{ui:Width (mm)}}, {{ui:Height (mm)}}, {{ui:Angle (°)}} and the offsets from the middle of the face. {{ui:Opacity (0–1)}} and {{ui:Gloss (0–1)}} change how it is drawn. {{ui:Over other decals}} puts it above another decal on the same face.

{{ui:Hidden}} leaves a decal out of the pictures. {{ui:Duplicate}} copies it on the same face, {{ui:Copy to face…}} onto another one, {{ui:Move to face…}} moves it, and {{ui:Remove}} deletes it. Every change is one undo step.

A decal follows its face when you change the model. If the face is gone, the decal is kept and marked {{ui:Face not found}}; use {{ui:Put on face…}} to put it on another face. In an assembly each placed part shows its own decals; open the part to change them. On a round face the picture is projected straight onto the face, so a small decal fits best.

The decals and their pictures are saved in the part file. A file without decals opens as it did, and an older version of PartCraft opens a file with decals and leaves them out.

In the fast engine a picture is cut out where it is less than half opaque; the path tracer blends it. Place a decal by hand: see the next section. The number fields stay and show the same values.

### Place a decal by hand

With a decal open ({{ui:Edit}}), the view draws four round markers on its corners and an orange ring with a knob round it.

- **Drag the decal** across the part: it follows the face under the pointer, and onto another flat or round face when the pointer gets there. It snaps to the middle of a face and to the face's edges (its side lands on the edge). Hold Alt to place it freely.
- **Drag a corner marker** to size it; the opposite corner stays where it is. Hold Shift to keep its proportions.
- **Drag the orange knob** round the ring to turn it. It snaps to right angles (0, 90, 180 and -90 degrees) within 4 degrees; Alt turns freely.

The {{ui:Width (mm)}}, {{ui:Height (mm)}}, {{ui:Angle (°)}} and offset boxes show the values as you drag, and each drag is one undo step. Esc while dragging puts the decal back. Sizing and turning are measured in the plane of the face, so on a round face they are best for small decals. Touch screens have not been tried.

## Use a picture in a manual

Pictures from {{ui:Render picture}} are kept (the newest eight) until you close the page. In [Illustrate](topic:illustrate), open a manual and click {{ui:Rendered picture}} among the annotation tools in the panel on the right. Put the picture in a corner of the view or over all of it. It is then saved inside the manual file and appears in the manual's exports. A large picture is made smaller to fit in the manual.
