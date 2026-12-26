# Character production and field review

Study 13 was integrated against the game after #120 (`2d29eeaf`). The repository includes the finished sheets, game integration and tests. The private character kit holds the editable models, master sheets and authoring evidence.

## What carries forward

Rowan J from Study 13 is the chosen player for this build. Keep the approved design at the master scale. Study A sets the cloak wrap, gold piping and silhouette. G sets the face. The fixed master combines a dimensional model with registered paint in four views. An isolated face test covers four expressions at five angles. A separate check compares 6,345 marked cloak pixels at rest in the front, quarter, profile and rear views. A moving cape, an arbitrary camera and a 27 × 40 field cel have different pixels. Keep a review of those outputs alongside the exact checks.

Use each resident's own shipped portrait, clothing, body proportions and gesture. Reuse the camera, timing, packing, validation and game integration. Record what was inferred. Keep a copy of the first pass and the reason for any retake. A faster render or a passing hash alone cannot establish an artistic improvement.

| Subject | Keep visible | New work to judge |
| --- | --- | --- |
| Rowan | Swept locks, G's expression, open pine wrap, diagonal piping, satchel, leaf | The wrap turns without closing over the reaching arm. Look for a steady gaze and alternating boots at 40 px. |
| Elder Maren | Silver braid, warm eyes, ivory inset, green mantle and gold medallion | The open palm separates from the braid. Check both quarters and the profile, where the edges briefly overlap. |
| Warden Cael | Dark swept hair, scar, silver shoulders and indigo mantle | The glove reaches his chest without hiding the sun. The reverse embroidery and salute are interpretations. |
| Briarling | Crown, berry clusters, hooked muzzle and rooted support | The closer arm must clear the chest in the reaction. The trial has a broader brow, bright berries and a narrower stance. Rear leaves are inferred. |

## Repeat the workflow

1. **Trace the actual reference.** Start with the ID used by the dialogue or battle code. Resolve alternate placements in portraits.ts. Find the active sheet and crop in pose-art.generated.ts. Save an unmodified portrait and field or battle cel, the source revision, map, camera and foot anchor. Loose sprite files may show older designs. Check the identity by name and placement, even if other actors reuse a sprite.
2. **Agree on the silhouette at both sizes.** Draw the neutral front, quarter, profile and rear. Add the opposite views when a braid, hand, buckle or bag changes sides. Use a constant camera, floor, scale and background. Look first at native size. Inspect the 144 × 192 master and a 4× enlargement for stray pixels. Record one feature to preserve and one defect to change. Keep the earlier version available for rollback.
3. **Model what turns.** Attach highlights, edging and embroidery to the surface. Give ornaments a physical attachment. Check that the hair covers the ear while the brow remains visible. Limit any angle-specific paint to its registered view and test its mask separately. Verify the isolated face before changing the pose. Inspect the extreme gesture at the game camera before baking the sequence.
4. **Animate to the role.** For residents, start idle at frame 1 and finish the loop at 61. Start greeting at 65 and finish at 105. At 40 fps sample every fifth and every second frame respectively, omitting the duplicate final pose. Check the seam and the transition to rest. Anchor the feet and delay the hem or braid. Check the hand against chin and clothing throughout. Stationary residents need no walking cycle. A travel animation needs its own contacts, turns and clearance checks.
5. **Paint, then reduce.** Use the character's pigments and an outer ink color. Render at twice the master dimensions. Quantize the master, then derive every field cel from a common foot pivot. A fixed crop prevents breathing from moving the soles. Check eye contrast after reduction. Follow head displacement and blinks when touching up native pixels. Rebuild and inspect the portrait separately. Compare decoded RGBA to the source, including transparent pixels, and keep the package hash.
6. **Wire the smallest useful set.** Add a resident record in the kit's pipeline/cast.json, a named sheet in render/field-cast.ts and all of its portrait aliases. Add explicit native accent coordinates in pipeline/features.cjs only if the small-size inspection warrants them. Extend the location test and asset expectations. Add no new world or save fields for appearance. Include decorative art in scene preparation only. Verify that the old pose still draws on failed download or wrong dimensions.
7. **Prove it in context.** Check the actual displayed portrait and final canvas, including the artwork used for the light and canopy masks. Test all placements on cold entry, a restored save, immediate talk, a second conversation, reduced motion, and a missing optional sheet. Check the first second and the return to idle. Stop against a wall, turn, tap once and cross the same two tiles at several frame intervals. Compare previous and updated captures at matched scale.
8. **Make a decision by subject.** Compare stills and motion before discussing implementation cost. Keep, retake or reject each character independently. Record the selected version, unresolved angles, reviewer, time to first acceptable output, retakes and measured device behavior. Require a separate check for public distribution using the existing clearance process.

## Runtime contract

| Role | Game cell | Directions | Timing |
| --- | --- | --- | --- |
| Rowan | 27 × 40 | Down, left, right, up | 12 idle, 24 walk, 16 run, 20 reach. One gait cycle spans two tiles. Walk uses 160 ms per tile. Haste uses existing travel progress. Reach lasts 800 ms on a chest or sign. |
| Resident | 32 × 40 | Down, west quarter, east quarter, up | 12 idle over 1.5 seconds. One 20-frame greeting over a second while speaking, then a held orientation. |
| Portrait | 112 × 118 | Front | The cast sheet takes precedence over earlier cameos when available. Legacy portraits remain available. |
| Briarling trial | 176 × 152 | Eight turn views and one battle perspective | 12 idle and 20 reaction frames. Review only. Gameplay still uses the existing four-pose combat contract. |

The current three characters occupy 544 field cells and three portraits. The four new WebP files add 555,170 encoded bytes. They occupy 2,713,472 bytes as uncompressed RGBA if all four are decoded. These figures exclude caches, DOM, GPU uploads, backgrounds and the earlier artwork. The offline HTML embeds all maps for review. Its file size is a separate measurement.

## Build and verify

Use a clean checkout for game verification. For a new bake, run the private compiler after any full pose import because the upstream importer rewrites the catalog. The four character packages carry their own source hashes and layout records. Verify new hashes against the [clearance ledger](POSE_CLEARANCE.md) before publication.

From the game root with the pinned dependencies available, run these checks.

```sh
node scripts/check-field-cast.mjs
node --test scripts/check-pose-clearance.test.mjs
node scripts/check-pose-clearance.mjs production
VITE_ELDERHALL_CANDIDATE=1 VITE_RELIQUARY_BROWSER_TEST=1 node --test src/game/render/field-cast.test.ts src/game/assets.test.ts src/game/dialogue-portraits.test.ts
```

From the private kit root with the game under game/, use the commands below. The kit README lists the dependencies. The first command is only needed to render the resident masters again. The second rebuilds the native files from the three frozen masters.

```sh
THREADS=3 bash pipeline/sample.sh maren cael
node pipeline/field.cjs game
node pipeline/motion.cjs game
bash pipeline/test.sh game
node pipeline/plates.cjs game
node pipeline/studio.cjs game
```

Compare the real browser build using [the art recovery checks](ART_WORKFLOW_QUALIFICATION.md) and [the two-step gait checks](ROWAN_GAIT.md). Preserve the negative controls. The field tests include the old art path, the newer sheet and a wrong-size image. A portrait that looks correct in the source file may lose to a different lookup in the UI. Check the image actually displayed. A loaded scene can precede its optional details. Warm the small cast portrait sheet with the destination when the player can speak immediately.

## Review boundary and rollback

The owner authorized the four finished Study 13 sheets for the public repository and game on December 26, 2026. The [release record](MAIN_RELEASE.md) identifies the files. Keep older decisions intact. Any changed package or file needs a new review. Keep source models and the Briarling trial private.

Run the build, browser and offline recovery checks after integration. Report physical S25 Ultra and ROG-14 performance separately from simulated timing. Capture portrait, landscape, warm and cold input, frame times and memory on the devices before claiming device results.

To compare a missing sheet, block that one optional request in the test browser and observe the earlier art. For a live regression, follow the [production recovery procedure](POSE_CLEARANCE.md#publish-from-main). Preserve saves and the append-only decision history.
