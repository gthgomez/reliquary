# Briar Road actors in 3.3

Emberkit and Gutterrat retain their Blender-authored rig packs, weighted poses, painted vertex colors and combat contact markers. The actor pass sends their skinned triangles to the same WebGL framebuffer as the terrain. A change in camera angle reveals different parts of the mesh and changes occlusion against foreground objects and the other actor. The stage applies one world scale from the bind pose, so a crouch or leap keeps its authored height. The mouth, chest, tail and guard sockets use the same pose and transform as the visible geometry.

Rowan retains the 3.2 painted command and pact sheets and all five landmark tracks. The renderer maps adjacent sheets onto one depth relief during a pose change. The painterly face, layered cloak and palm position remain tied to the selected pose. The relief suits the opening's limited camera angles. A reverse view would show the same painted surfaces and would require new art for a convincing turnaround.

## Renderer interface

`createCast33` uses the stage's active framebuffer, viewport, and depth test. Coordinates are world meters with X across the road, Y away, and Z up. For the creature meshes yaw zero faces +X. For Rowan yaw zero presents the painted profile on the XZ plane. The API accepts a view-projection matrix, a ground point, yaw, height and optional opacity and night lighting. It yields world-space landmarks and bounds. The stage can query a prepared pose with `draw: false` to register contact before drawing it.

Creature opacity controls depth coverage during fades. Rowan blends premultiplied atlas color and discards transparent texels before writing depth. The draw methods use dedicated vertex arrays. They leave the framebuffer, viewport and depth configuration in place, with blending off and vertex arrays unbound.

## Verification

Run the isolated browser check from the repository root with Chromium and SwiftShader.

```sh
RELIQUARY_QA_CHROMIUM=/path/to/chromium node tests/browser/briar-depth.mjs
```

The check loads the actual rig packs and both Rowan atlas images. It compares unobstructed rendering with near depth covering half the screen and the entire screen. Each actor must draw on both sides in the positive control. Near depth on the left must remove those pixels while preserving the count on the right. Full depth coverage must remove all actor pixels. The Rowan sample is taken midway through the blend between the wind-up and release cels.

The original rig, motion, transition, camera, and contact tests also pass. Browser software rendering verifies the depth behavior. Phone frame pacing requires a device measurement.
