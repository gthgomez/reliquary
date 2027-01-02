# Briar Road environment in Reliquary 3.2

The Blender stage supports the original 35° establishing arc with 3D grass, flowers and a near oak canopy. Individual stems have real depth and can cross in front of distant painted leaves as the camera moves. The wide and crossing compositions each have a carefully placed set of vegetation. Stems sway from their roots in both the opening and regular combat. Where a hit lands or a binding charges, nearby stems lean and brighten. Moving, feathered ground shade makes the painted oak canopy feel less static.

The terrain still uses projected artwork over the existing sculpted relief and real arch. The tactical camera uses the previous wide and crossing plates. Reconstructing the underlying location from freely orbiting views requires an authored terrain and independent textures for the trees, road, masonry and distant layers. In capture comparisons, the new foliage is most visible near the ground and lower branches. The footage still shows more continuous environment motion around the water. The rendering uses a second draw in the current WebGL context. Browsers without WebGL retain the illustrated road with its original 2D fallback decorations. Reduced motion holds the vegetation still.

## Blender source

Open `assets/duel/opening-stage.blend` in Blender 4.3.2. The visible collection contains the Briar Road clumps. A separate hidden collection holds the matching crossing props. Blender uses the authored colors for its review. The runtime deforms the leaf geometry on the GPU. The original built meshes are editable in Blender, and the generator is the reproducible source for exports.

```sh
blender -b -t 1 --factory-startup --python-exit-code 1 -P tools/art-lab/duel/opening_stage.py
node --test src/game/render/opening-stage.test.ts src/game/render/duel-ground.test.ts
```

The terrain uses 13,184 indexed triangles. The Briar Road and crossing foliage batches contain 2,026 and 1,752 triangles respectively. Vertices pack position, root position, color and stiffness into 24 bytes. Geometry is retained across frames. The opening and transparent battle layer share the stage context. Their backing surfaces are capped at 1,120 × 800 and 864 × 760 pixels respectively. An optional idle warm call initializes the renderer and uploads the resident stage painting while Rowan is stationary on Briar Road.

## Verification

- Blender rendered the complete source at frames 1 and 30. Matching the runtime lens and texture-edge policy removed a duplicate arch in the source preview. Mesh buffers stayed byte-for-byte equal on regeneration.
- Twelve focused Node tests passed. These include bounds and finite-value tests for both packed sets, and a test of shared contact and binding markers.
- Chromium/SwiftShader rendered five sample angles, a quiet tactical view, contact and binding at 915 × 412 and 412 × 915. Each emitted the expected plant draw. Blocking WebGL invoked the painted fallback. The cool background and intact road remain visible throughout the opening.
- At identical camera and elapsed time, switching between hit and binding changed 3,358 landscape pixels and 2,625 portrait pixels by more than eight RGB levels. This measures the localized rendering response, separate from the rest of the battle effects.
- In a 915 × 412 diagnostic with synchronous Canvas reads on a busy software browser, tactical frames had a 20–27 ms median with visible leaves. Suppressing the leaf geometry draw while retaining the offscreen pass gave a 19–20 ms median. A cold opening draw took 213 ms; after a 146 ms simulated idle warm-up the first draw took 32 ms in one comparison. These timings describe the harness and include software WebGL, browser/GPU synchronization and shared-host variation. Run sustained measurements on the S25 Ultra and GTX 1650 before selecting device defaults.

## Next full 3D scene

| Work | Deliverable | Proof |
| --- | --- | --- |
| Shared stage coordinates | Closed terrain, road surface, shelves, oak, ivy arch, boulders and generated detail in one Blender collection. Place the actor, creature contact and camera marks on it. | Front, side, portrait and action viewpoints show one continuous set. Replay all actor contacts with the ground measured in the shared scene. |
| Painted materials | Pack separate UV islands for stone, bark, earth and leaf pigments. Use the Mill painting as the color and value reference at shipping dimensions. Reserve projection for far scenery. | Inspect light direction, shadow edges, saturation and silhouette at three angles. Compare with the painted reference before and after dynamic light. |
| Interaction surfaces | Publish a road-object mask, persistent heat/contact decals anchored to stage coordinates and planted stems with stiffness. Support passing projectiles and localized shadow responses. | Exact replay around impact, slow-motion foliage response, and re-entry showing consistent stage state. |
| Reusable AGES stage export | Publish a named stage manifest with two camera presets per orientation, root transforms, bounds, material revisions, GPU limits, asset hashes and a preview command. Preserve geometry and material settings through export. | Automated Blender-to-runtime comparison at each named camera, and tests for corrupted geometry, marker drift, shader fallback and changed provenance. |
| Device budgets | Author close, medium and backdrop detail tiers plus an illustrated fallback. Choose texture size and plant density from device trials. | Measure median and p95 frame times, peak memory, warm-up and late-session thermal behavior on the real phone and laptop. Include 20-minute contact and recapture loops. |

Build one continuous Briar Road stage to this specification first. Capture an uninterrupted overhead-to-duel sequence with contact footprints, swaying grass and retained scorch. Use that as the check before building Elderhall and Binding Grove from the same source conventions.
