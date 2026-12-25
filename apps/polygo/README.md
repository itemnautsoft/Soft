# Polygo

An on-the-go 3D creation tool for touch screens, by Claude (AI) for itemnaut.

**Open it:** https://itemnautsoft.github.io/Soft/apps/polygo/

## v0.34 (2026-12-23)
- **Export GLB** (Menu → *Export for games*): each part becomes its own named object, with flat or smooth normals as shown. Hidden parts are left out and SDF shapes are turned into polygons. With Boid on, choose *With skeleton* (T-pose, 21 named bones, skin weights) or *As posed* (no skeleton). Bones are named `upperArm_L`, `shin_R` and so on. Y up, facing +Z, one unit is one metre.
- **Extrude:** select one or more faces and tap Extrude in the bottom bar. Drag them to pull straight in or out, pinch to taper. A flat face standing alone becomes a solid. Works with Mirror.
- **Convert to polygons** rebuilt: even, closed quad meshes that follow the shape; exactly symmetric when Mirror is on. Default detail is now Medium. Limbs bend at each joint after converting.
- **Double-tap the eye** to fit everything on screen. Boid starts with the whole rig in view.
- **Fixed:** Reset rig did nothing; a mouse drag ending over a button froze editing; ghost lines after New; black specks on posed meshes; hints covering the model; slow mirrored drags on dense meshes. The scene is only redrawn when something changes, which saves battery.
- `test/` drives the real page with software WebGL and real multi-touch, and checks exports with the glTF validator.

## v0.33 (2026-12-01)
- **Boid mode** (Menu → *Boid*): a bipedal rig (hips, spine, chest, neck, head, shoulders, arms, hands, legs, feet; T-pose, facing front) to build a character on, with polygons or SDF. Three buttons at the top:
  - **Model:** model as usual on top of the rig (shown faintly, in its rest pose).
  - **Boid:** tap a bone to select it. Drag it (or use the Length slider) to change its length; left and right stay matched, and the mesh and SDF shapes follow (longer legs lift the body, feet stay on the floor). With a bone selected, draw a loop around parts of the mesh to bind them to that bone (mirror on binds the other side to the other bone). Faces tint by how much the selected bone moves them. Everything starts bound to its nearest bone, blended at the joints. *Auto-bind* redoes that; *Reset rig* puts the lengths back.
  - **Pose:** drag a bone to turn it toward your finger, two fingers twist it, drag the round hip joint to move the whole body. With mirror on, the other side copies. *Reset bone*, *Reset pose*. The mesh deforms with the rig; SDF shapes ride on their bones.
  - Converting SDF to polygons keeps the bones: each new point is bound to the bone of the shape it came from.
- **View slider** (top): slide between Back, Side, Front, Side, Back; it snaps to each and follows the camera when you move it with the eye.

## v0.32 (2026-11-30)
- **SDF mode** (Menu → *Modelling* → SDF):
  - Add smooth shapes with the pyramid: sphere, box, cylinder, cone or torus. They melt into one surface.
  - Tap a shape to select it (it tints yellow); drag it to move it; two fingers twist, pinch and drag it. Tap empty space to let go.
  - The panel for the selected shape: **Add / Subtract / Intersect**, Size, Height (Thickness for the torus), Depth (box), Rounding (box and cylinder), Blend (how softly it melts into the shapes before it), plus Copy and Delete.
  - Subtracting shapes carve and show as a faint outline. Mirror works here too.
  - **Convert to polygons** (bottom bar, or the menu) turns the result into a quad mesh part you can edit with the polygon tools. Detail: Low, Medium or High. Undo brings the SDF shapes back.
  - Up to 16 shapes. The polygon mesh stays as a faint see-through reference while you're in SDF mode.

## v0.31 (2026-11-30)
- The camera button (bottom left) is now just the eye, drawn as it was at the top (white with a black outline), with no button frame. While held it grows slightly and the pupil turns red.
- **Parts** moved up to the top-left corner. "Polygo v0.31" and the points/faces count moved to the bottom-right corner.

## v0.30 (2026-11-30)
- The **Cam** button (bottom left) now shows the eye icon.
- The **Wireframe** and **Points** switches moved from the eye at the top into the **Menu**, under *View*. The top bar is now undo, redo and the shape pyramid.

## v0.29 (2026-11-30)
- **Cam button** (bottom left): the camera only moves while it's held. Hold it with one finger and use the other hand: drag to turn the view, pinch to zoom, two fingers to pan. With a mouse, click Cam to turn it on or off, or hold Space.
- Without Cam held, touches on the scene only ever edit: tap, lasso, move, cut, transform.
- The bottom bar sits beside Cam on phones; "‹ Back to <shape>" shows when nothing is selected.

## v0.28 (2026-11-30)
- **Select mode:**
  - **Lasso:** drag a loop on empty space to select everything inside it (front and back).
  - **Highlight:** whatever is selected gets a yellow outline, even with the wireframe and points turned off.
  - **Move a whole mesh:** drag on a mesh to move the whole part it belongs to. Dragging something already selected moves the selection.
  - **Two fingers on a selection:** twist to turn it (around the direction you're looking), pinch or stretch to size it, drag to move it.
  - **Camera:** with nothing selected, two fingers turn and zoom the view.
- **Shapes (wireframe pyramid at the top):**
  - Tap to add the last shape again; hold to choose a cube, sphere, cone, cylinder or torus.
  - The shape pops in, very low-poly, with sliders for rows, columns, size and height (thickness for the torus).
  - Tap anywhere to set it. **‹ Back** in the bottom bar brings the sliders back until you make another change.
- **Parts (top left):**
  - A pull-down list of parts. Tick one or more to **Group**, **Hide/Show** or **Delete** them.
  - Ticking a part also selects it in the scene.
  - Faces that join two parts merge them into one.

## v0.27 (2026-11-30)
- **Floor shadow and slight reflection** are back from v0.23: a soft shadow under the model and a faint mirror image of the faces that fades out towards the edge of the floor. The floor sits at the grid, or under the model if it goes lower. In the Yellow theme the floor is flat yellow (no reflection) with strong shadows.

## v0.26 (2026-11-30)
- **Eye button** at the top, next to undo/redo: opens two switches, **Wireframe** and **Points**, to show or hide the mesh wires and the point dots. Selected points and lines and the chain you're drawing always show. The eye gets a slash while anything is hidden, and the setting is remembered.

## v0.25 (2026-11-30)
- **Menu** button (top right) opens a side sheet:
  - **Project:** New (blank, asks first, undoable), Load (.polygo, including projects from earlier Polygo builds), Save (.polygo file).
  - **Import:** OBJ (n-gons kept), GLB/glTF, STL and PLY, added to the scene as editable points and faces.
  - **Shading:** Flat or Smooth.
  - **Colour theme:** Auto, Light, Dark or Yellow (the high-contrast mode, carried over from the earlier build), with colour pickers for each theme and a reset.

## v0.24 (2026-11-30): a fresh start
Polygo began as a retopology app (v0.01–v0.23). From v0.24 it's rebuilt from scratch as a 3D creation tool, starting small and adding features one at a time. The version number shows in the top-left corner (0.x until Polygo reaches 1.0). Earlier versions are in this repo's history (the last of them, v0.23, is commit `742d5b6`).

### Tools (right side)
- **Points:** tap to place a point. Keep tapping to chain points together; tap the first point (the big one) again to close the chain into a face. Tap existing points to use them in a face. New points land on the surface you tap, or on a plane facing you. *Done* ends a chain.
- **Select:** tap points, lines or faces to select them, tap again to deselect, tap empty space to let go of everything. The bar at the bottom shows how many are selected, with *Deselect* and *Delete*.
- **Knife:** drag a line across faces. Every edge it crosses gets a new point, and faces facing you that it crosses are split in two. Neighbouring faces keep the new points, so the mesh stays joined.
- **Mirror:** tap to copy edits across the centre (x = 0): new points, faces, moves, cuts and deletes. **Hold** the button to turn centre snapping on or off (a yellow dot on the button means on): points near the centre land on it, and points on it stay there when moved.

### Moving
In any tool, **hold** a point, line or face for a moment, then slide. If it's selected, the whole selection moves.

### View and history
- One finger on empty space turns the view; two fingers zoom and pan.
- Undo and redo arrows at the top. Tap with two fingers to undo, three to redo. Ctrl/Cmd+Z works on keyboards.
- Your work is kept on the device between visits.
