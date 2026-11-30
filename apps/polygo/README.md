# Polygo

Touch-first low-poly modelling and retopology in the browser (three.js). Live at
https://itemnautsoft.github.io/Soft/apps/polygo/ and kept in sync with the claude.ai
artifact https://claude.ai/artifact/9r6kfueP1DJ5TWi8ZPS6yf. It was called Retopo Studio until 2026-11-26;
the old address `apps/retopo-studio/` redirects here.

## Modes
- **Retopology:** import a sculpt (BLEND, OBJ, GLB/glTF, STL, PLY, FBX, Collada) and build a separate
  low-poly mesh that snaps to its surface. You can hide the sculpt, fade the low-poly, put the sculpt's
  texture on the low-poly (🎨) or run a rough automatic pass (✨) that makes triangles to clean up by hand.
- **Free modelling:** turn snapping off (🧲) to place points on a plane facing the camera.
- **Mirror (🪞):** copies every edit across the centre line (x = 0).
- **Draw (✏️):** draw with a finger, stylus or Apple Pencil instead of placing points one by one.
  - A closed outline puffs up into a rounded shape (*Soft*, the Teddy method: wide parts fat, narrow parts thin) or becomes a flat cut-out with crisp edges (*Sharp*).
  - An open line becomes a tube. Pen pressure sets its thickness as you go.
  - *Puff* sets how fat shapes and tubes are; *Low / Mid / High* sets how many faces soft shapes get.
  - Soft shapes come out as clean quads (the same quad maker as auto retopology), so they stay editable with every other tool.
  - Shapes sit at the depth of whatever is under the stroke, so drawing on the sculpt adds parts to it. With mirror on, each shape gets a mirrored twin.
  - Once a pen has touched the screen, fingers only turn the view, and a resting palm is ignored.
  - The stroke shows as you draw, with a see-through preview of the shape you'd get if you let go now.
  - Draw mode starts with the wireframe and points off, so you see only the mesh you're making.
- **Shading button** (◍, under Points) switches the mesh between flat shading (every face its own tone) and smooth shading (tones blend across the surface). It's remembered on the device.
- **Wireframe and Points buttons** (under the see-through slider) show or hide the wires and the points. Draw mode keeps its own setting; both are remembered on the device.
- **Rig (🦴):** every shape has a skeleton. Drawn outlines get Teddy's centre line (a branch into each arm or leg), tubes get a chain along the stroke, and any other mesh part gets a straight chain along its length.
  - Drag a dot and the bones between it and the big ringed root dot bend, keeping their lengths, while the mesh follows. Drag the root to move the whole shape.
  - With mirror on, a shape's mirrored twin bends the same way. Rigs are part of undo, saved projects and autosave.

## Retopology helpers
- **Auto retopology (✨):** choose *Quads that follow the shape* or *Quick triangles*, a face count (slider from 100 to
  10,000, or quick picks Light 300, Medium 1,000, Detailed 3,000, Dense 8,000), smoothness, and
  whether to mirror across the centre line. The quad option is the Instant Meshes method (orientation field, position
  field, then extraction), written in JavaScript in `qremeshSrc` inside the page. It runs in a background worker that
  starts only when you press Make quads, with a progress bar and Cancel. Tested: 83 to 97% quads and closed meshes on
  test shapes; a 330,000-triangle sculpt becomes 1,500 quads in about 3 s on a laptop.
- **Overlap warnings:** removed on 2026-11-29 at itemnaut's request. Faces are still kept wound the same way, so exported normals are clean.
- **Ring tool:** hold a quad and two arrows appear along its directions. Tap one and Polygo cuts a slice through the
  sculpt along each side of the quad, then lays evenly spaced quads along those two slice loops. A slice through a
  closed sculpt is always a closed loop, so the ring always reconnects exactly onto the first quad. On an open sculpt
  where the slice has a gap it says so instead of leaving half a ring. Works with mirror.
- **Lasso (➰):** Tuto jumps to the bottom-left corner and swings a lasso. Pick *Points* or *Faces*, then draw a loop:
  it gets an orange outline and fills with orange as you draw, and what it will catch lights up live. When you let go
  Tuto throws the rope, it pulls tight, and the catch is his. Only what you can see is caught: a depth snapshot taken
  when the loop starts leaves out anything hidden behind the figure. You can also tap points (or faces) one by one to
  add them, and tap again to let one go; tapping empty space lets go of everything. Drag the catch to move it, drag the
  *Scale* button left or right to shrink or grow it, or *Delete* it. Mirror keeps the other side matched, and with
  snapping on the catch is pressed back onto the sculpt when you let go. *Done* puts Tuto back in the scene.

- **Controller (bottom left):** tap *T* (move), *S* (scale) or *R* (rotate), then drag on the round pad. It works on the
  lasso catch, or on the whole low-poly mesh when nothing is caught. With snapping on, points press back onto the
  sculpt when you let go (very large moves on very dense sculpts skip this, and say so). The 🏀 and ➰ buttons sit
  above it.
- **Floor:** the model stands on a soft reflective floor. A mirror disc sits under a floor-coloured cover that lets
  about a tenth of the reflection through in the middle and fades it out at the rim, so the floor melts into the
  background. The main light casts real shadows from the sculpt, the low-poly faces and Tuto (onto the floor and onto
  the sculpt). Wires, points and highlights aren't reflected. The floor follows the lowest point of the model.
- **Peeking Tuto:** the T/S/R controller and the 🏀 / ➰ buttons stay tucked away. Tuto's head peeks up from the bottom-left corner (from the eyes up). Tap him: he ducks out of sight and the controls pop up in his place. After about 12 seconds without a touch on them they drop away and Tuto pops back up.
- **Menu (☰):** projects (New, Open, Save), export, auto retopology, the theme, and a list of every button and gesture with its name.
- **Themes:** Auto (follows the device), Light, Dark or Yellow (high contrast: yellow background and floor, white sculpt and low-poly, hard solid-black shadows, no reflection). Each theme's accent, highlight, background, panel, page and text colours can be changed, and the choices are remembered on the device.
- **Look:** red, white and yellow, after itemnaut's reference board (RX-78 Gundam, Sakura, Sailor Moon, the Playskool
  tape player), with the poster's deep navy for dark mode. Tuto wears the sketched outfit: white body, yellow shoulder
  pads, a red V across the chest, navy trousers, red boots, gloves and joystick (only this app's copy of him).

## Tuto
Tuto from [Tuto](https://github.com/itemnautsoft/Tuto) lives in the app, with his body, poses and basketball dribble
copied straight from Tuto Maker. He laps your model dribbling (crossovers, spin moves, fingertip spins), leaps up
to swing from your points, goes hand over hand along your edges, and stands on the top points. He only looks at the
mesh and never changes it. If you drag a point he's holding, he holds on. Poke him and he hops out of the way, or
hangs on no longer; drag him to carry him somewhere else. 🏀 turns him on or off.

## Touch controls
- Tap the surface to drop a point. Four points make a quad, or tap the first point again to make a triangle.
- Drag a point or an edge to move it.
- Double-tap an edge to extrude it.
- Hold an edge to add an edge loop. Hold a point to delete it.
- Drag one finger on empty space to orbit. Use two fingers to zoom and pan.
- Undo (←) and redo (→) are plain white arrows with a thin black outline at the top. Tap the screen with two fingers to undo, three fingers to redo.
- ✕ cancels an unfinished face.

## Teddy mode (☰ → Tools → 🧸 Teddy mode)
A recreation of Teddy, Takeo Igarashi's 1999 sketch modeller (Igarashi, Matsuoka and Tanaka, SIGGRAPH 99), as close to the original as possible: a white page, thick black outlines, pencil-dot shading, red strokes, the red mode label (CREATION, EXTRUSION, BENDING) and grey Init / Undo / Bend / Style buttons. Every operation is a stroke, read by where it starts and ends:
- **Create:** on the empty page, draw an outline. It's inflated into a round shape (wide parts fat, narrow parts thin).
- **Paint:** a stroke that starts and ends on the shape is painted on its surface.
- **Extrude:** a closed stroke on the shape turns red. Turn the model to see the red line from the side, then draw the silhouette of the extrusion out from it and back. The new part joins the shape with no seam. A tap turns the red line into a painted line instead.
- **Cut:** a stroke across the shape, starting and ending outside it, removes the left-hand side and leaves a flat cut. A tap finishes; a stroke from the cut extrudes it.
- **Smooth:** a closed stroke on the shape, then a scribble: the surface inside is rebuilt smooth.
- **Erase:** scribble over a painted line.
- **Bend:** press Bend, draw a reference stroke along the part, then a target stroke.
- **Style** switches to the polygon view; **To Polygo** carries the model into your mesh; **Exit** goes back (the Teddy model is kept).
- Two fingers (or the right mouse button) turn the camera; pinch or scroll zooms.
- Differences from the original: cuts are straight (from the stroke's start to its end), undo keeps 30 steps instead of 2, and the built-in sample models (teddy, dragon, bunny…) aren't included.

## Paint 3D mode (☰ → Tools → 🖌️ Paint 3D mode)
A recreation of Microsoft Paint 3D (2017–2024): a white canvas in a grey workspace, a tab bar (Brushes, 3D shapes, Canvas) and a side panel (a bottom sheet on phones).
- **3D models** (man, woman, dog, cat, fish) and **3D objects** (cube, sphere, hemisphere, cone, pyramid, cylinder, capsule, donut): pick one, then drag on the canvas to place and size it, or tap for the usual size.
- **3D doodle:** *Sharp edge* (flat cut-out), *Soft edge* (puffed) and *Tube*. A blue dot marks where the outline started; connect back to it, in one stroke or several, to make the doodle 3D. A tube is made when you lift your finger, and Apple Pencil pressure sets its thickness.
- **Selection box:** tap an object for Paint 3D's blue box. Drag inside to move it, the corner squares to scale it, the round handles to turn it (left: tip forwards or back, top: spin, right: turn sideways) and the bottom one to push it nearer or further. Copy and Delete are in the panel.
- **Colours and finishes:** 18 colours and Matte, Gloss, Dull metal and Polished metal, for new objects or the selected one.
- **Brushes:** Marker, Pencil, Crayon, Spray can, Eraser and Fill, with thickness and opacity, painting on 3D objects and on the canvas.
- **Canvas:** show or hide it, or clear it.
- **3D view:** off, the camera faces the canvas (one finger on empty space pans, two fingers zoom); on, one finger turns the scene. Turning it off swings back to the front.
- Undo and redo (30 steps), **To Polygo** (carries every object into your mesh, without the colours) and **Exit** (the scene is kept).
- Not included: Paint 3D's 2D shapes, stickers, text, effects, Magic select, Remix 3D and the other brushes.

## Fixes (2026-11-29)
- The low-poly mesh no longer vanishes (leaving only its wires) when the camera looks down at the floor: the see-through mesh didn't block the floor drawn after it, so the floor is now drawn first.
- The lasso rope and the draw stroke now actually show: hiding them used a switch SVG elements don't have.
- Lasso has a *Deselect* button.

## Files
- **Projects:** *Save* makes a `.polygo` file (gzip) holding the mesh, the settings, the camera and the original sculpt file, so work can carry on later or on another device. *Open* takes it back (zipped saves from the claude.ai version open too). Work is also kept on the device as you go, so reopening the app picks up where you left off; *New* starts fresh.
- **Export (⬇):** OBJ (keeps quads), GLB, STL or PLY. On this site they download directly. In the
  claude.ai version they arrive as a .zip, because artifacts can only save certain file types.
- **.blend import:** reads mesh geometry and object placement from Blender 2.6 to 5.x files, including
  compressed ones. Materials and modifiers aren't read. For Multires sculpts only the base mesh comes
  through, so apply the modifier first.

## Not done yet

Wood carving and the reference-image box were removed on 2026-11-27 (they're still in the repo history, up to commit `010476e`).
