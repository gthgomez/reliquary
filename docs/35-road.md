# Briar Road 3.5 • The mill road

The Elderhall candidate uses a 3D arena for Emberkit versus Gutterrat on Briar Road. Rowan is a skinned painted relief with authored angles. The skyline uses distant art. The campaign retains its existing maps and other encounters retain their previous rendering paths.

## Run the encounter

Use Node 24, project dependencies and the matching AGES branch in a sibling gamedev directory. Run from the game root.

```sh
RELIQUARY_ELDERHALL_CANDIDATE=1 VITE_ELDERHALL_CANDIDATE=1 node scripts/build-web.mjs --candidate
python scripts/briar-review.py --ages ../gamedev --out ../Reliquary-3.5.html
```

Open the HTML in a WebGL2 browser. Each load starts with an isolated save. **Walk the road** follows the inspection path. **Enter battle** starts the first encounter. Choose Skills → Cinder, let Gutterrat retaliate, then try Bind → Thorn Sigil. Rolls can fail. **Run device test** uses controlled rolls and finishes the current round after the requested duration. Reports stay local. The wrapper embeds the game module once and reuses its text in each isolated child. The service worker includes the larger candidate bundle within a bounded 2.25 MiB precache limit and fails the build on an oversized omitted asset.

## What changed

| Pass | Implementation | What still needs review |
| --- | --- | --- |
| P0 | Broken beveled paving along the actual road mesh, a diagonal strip of sun and a cooler canopy behind Rowan | Some paving rows still look regular. Distant trees have a faceted outline. |
| P1 | Front and rear three-quarter drawings, 20-joint motion master, seven moving parts, delayed cloth and a supported turn | Limited angles. New views appear during signal and greeting. This is not a freely rotatable human model. |
| P2 | Sculpted cheeks, ruffs, brows and tail detail. New planted landing and a deeper crouch into Nip | Watch the mouth and ear silhouette during the fastest impact. |
| P3 | Three streams, split rock lip, moving mist, foam and rings, spell-responsive wet rock, traveling wind | Compare the brightness of the sheet against a phone-sized subject. |
| P4 | Fine grass is grouped by blade for distance culling. Hardware-filtered value noise replaces repeated fragment hashes. Optional timer queries cover terrain, water and actors | More stones increase submissions on live camera shots. The command cache only helps held views. |
| P5 | Companion AGES tools inspect posed soles at half frames, projected bounds, hand registration, missing shots and measured frame intervals | Human review remains necessary for expression, translucency and partial occlusion. |
| P6 | Offline one-minute and twenty-minute replay, exported report, early and late diagnostics and flags | Actual S25 Ultra and ROG-14 runs remain open. |

## Rebuild and verify

Use Blender 4.3.2. The set and creature scripts document their invocation at the top of the files under tools/art-lab/duel. Rebuild the surface atlas before changing UVs. Keep the .blend, compressed mesh and generated manifest together. The 3.5 turns sheet is a separate source for the Rowan motion master. The existing command and pact art still works if the angle sheet is unavailable.

Run npm test, npm run typecheck and npm run test:pwa. Set RELIQUARY_STATIC_ROOT to the absolute .vercel/output/static path, RELIQUARY_ELDERHALL_CANDIDATE and RELIQUARY_STAGE_WEBGL to 1 and specify a local Chromium executable with RELIQUARY_QA_CHROMIUM. Use tests/browser/road-entrance.mjs in landscape and portrait, briar-depth.mjs for actor depth, briar-motion.mjs for motion controls and battle-duel.mjs for combat and recruitment. The draw witness now reads both RD02 triangle counts from the exported rigs and rejects ambiguous counts.

Use ages_blender/ROAD35.md in AGES for the paired takes and cached verification workflow. The clean run measured 248 camera projections with a maximum difference under 0.001 px at 960 × 540. An 8 cm displacement produced a 16 px disagreement. The animal rig checks sampled 600 poses each. A half-frame audit caught a lifted paw between settled keys in Blender. Correcting the source interpolation left the exported integer-frame pack byte-identical. The WebGL registration comparison checks math. It does not establish that a painted finger surrounds a glowing talisman. Inspect the draw frame and release separately.

## Cost and remaining decisions

The 3.4 precache was 45,085,361 bytes. The final 3.5 precache was 45,360,847 bytes. Removing duplicate module and font text reduced the standalone demo from 69,019,152 to 63,151,707 bytes. At the matched 960 × 540 capture, command submitted 56,229 terrain corners instead of 59,316. Spell playback submitted 119,517 instead of 111,132. Prioritize the moving shots.

The next useful renderer experiment is a simplified distant road with baked bevel lighting. Compare it at fixed internal resolution, including a low camera pass over the seams. Reject visible popping or floating paws. Keep the live cast and three water streams. Compare elapsed frame gaps on actual devices before spending more geometry on the background.

The one-minute browser smoke run lasted 64.7 seconds and completed three encounters under concurrent development load. The long-run validator rejected the short report. Do not infer hardware performance or temperature from that run. Target at least 30 Hz with p95 below 40 ms for every major phase, track resolution changes and flag a drop above 10% from the first to last fifth of each real session. Collect both device reports before scaling this approach to Binding Grove.
