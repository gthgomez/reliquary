# Briar Road 3.4

The Elderhall candidate stages Emberkit versus Gutterrat on the same 3D road from first encounter to reward. The [3.3 controls and fallback routes](33-road.md) still apply. The guided walk is for set inspection. The surrounding campaign still uses tiles. No save migration is needed.

## Build an isolated review copy

Check out the matching AGES branch codex/briar-road-34 in a sibling gamedev folder. With the existing dependencies and Node 24, run from the Reliquary root.

```sh
RELIQUARY_ELDERHALL_CANDIDATE=1 VITE_ELDERHALL_CANDIDATE=1 node scripts/build-web.mjs --candidate
python scripts/briar-review.py --ages ../gamedev --out ../Reliquary-3.4.html
```

Open the HTML in a modern WebGL2 browser. Save storage is local to this page's memory. Reloading starts fresh. **Enter battle** forces an encounter on a short walk. Attack with Skills → Cinder, then Bind → Thorn Sigil. Normal play can break a sigil. **Run device test** replays controlled rolls and exports a local report. The one-minute check and 20-minute trial both finish their last round. Match the report against the same build with AGES road_field.py. See the AGES file ages_blender/ROAD34.md for Blender verification and device instructions.

## How the set changed

- The Blender master contains 47,941 terrain and vegetation triangles. Generate the 2048 × 1024 local atlas with Python, Pillow and NumPy before running road33.py. The road uses UV regions for bark, petals, stone and dirt. The mountains still rely on distant artwork. Monitor repeated stone edges, sharp flowers and the top of the waterfall.
- At load the renderer groups whole triangles into three-meter cells and partitions moving vegetation from fixed scenery. The six-plane visibility test expands bounds for motion. At a steady command camera the renderer keeps color and depth for the static part. It draws moving leaves, water, actors, light shafts and effects over that depth. An incompatible buffer falls back to direct drawing. Camera movement, changing light and scorch effects need a live scene. The idle camera holds still while waiting for commands.
- Rowan uses a newly timed Blender motion rig with delayed cloth, turn depth and a firmer planted foot. The skinned relief preserves the current painted poses. His face and the back of his coat have limited viewing angles. The creatures have articulated rigs. Emberkit reaches and absorbs its landing. Gutterrat slows into a crouch before the challenge.
- A wrong atlas fails the import check and runtime digest check where Web Crypto is available. Browser tests check a depth transfer and reuse, independent occlusion of each actor, wind and stillness under reduced motion. Keep the GPU, CPU and illustrated escape paths tested.

## What the run established

Blender 4.3.2 and AGES compared 248 projections across the entrance sequence. Maximum discrepancy was under 0.001 px at 960 × 540. Moving the witness by 8 cm produced 16 px of disagreement. Each animal contributed 600 sampled poses. Local paw joints held to within 0.000001 Blender units during the measured settled portions of landing (frames 13–25) and challenge (8–18). This is a local rig check. Camera tracking and skin deformation still need review on screen.

The final comparison used six fresh Chromium launches per version at 915 × 412. We ran three blocks in 3.3, 3.4, 3.4, 3.3 order. Each completed a successful Relic pact. Both versions reached a 512 px internal width at command. The table shows the median of six per-run callback rates. The spell rows measure the catch phase after choosing a sigil.

| Phase | 3.3 Hz | 3.4 Hz |
| --- | ---: | ---: |
| Opening | 21.30 | 20.80 |
| Command | 21.60 | 36.30 |
| Binding | 24.05 | 23.15 |
| Reward | 23.30 | 21.90 |

Only stationary command clearly improved. The median of command p95 gaps dropped from 75.05 to 41.70 ms. The first block overlapped briefly with a packaging check. The second had two weak spell runs at 17.9 and 19.1 Hz on 3.4. In the isolated third block 3.3 also dropped to 18.0 Hz once. We retained every run. The result does not establish a cause for these stalls. Software-rendered callback gaps do not forecast physical GPU performance.

The one-minute trial finished its fourth battle at 71 s with 1,163 3D composites and zero context losses. The long-run verifier rejected this report as expected. The 20-minute runs on the two physical devices are still open.

The candidate precache grew from 44,378,611 to 45,085,361 bytes, about 1.6%. The new surface is 685,462 bytes compressed and 8 MiB at RGBA8 before mipmaps. A 512 × 230 RGBA8 and packed depth cache adds about 0.90 MiB. The single-file review grew from 61.85 to 69.02 MB because the isolated trial embeds a second entry script. Avoid shipping that test wrapper in the normal game.

## Next pass • one scene worth scaling

1. **Win the command shot first.** Use the current wide view plus a second composition with a darker canopy, clear light behind Rowan and a simpler strip under the creatures. Break up the arch outline with individually placed missing stones, trailing vines and pooled shade. Paint stone wear, lichen, worn ruts, deep roots and leaf clusters in local UVs. Keep only detail that reads at 412 px high. Compare the two without labels at phone scale before adding more props.
2. **Give the actors stronger silhouettes.** Author a new painted front three-quarter and rear three-quarter Rowan from the same face and cloak study. Separate hand, sleeve, collar and hem. Test the turn through the signal and greeting before committing to a full turnaround. Sculpt the brow and cheeks of Gutterrat, add directional fur to Emberkit and exaggerate rear-leg compression before Nip. Check paw movement against terrain, grip error under 2 px and the face and talisman remaining in frame in both orientations. Judge the full windup through recovery.
3. **Build a living cascade.** Model a rock lip, split the sheet over three differently timed channels, animate thinning ribbons, mist, impact foam and rings. Carry the wind through nearby stems before distant branches. Dim fine motion behind the spell and let its light catch the wet stones. Test a ten-second silent hold, the opening and all attack cuts. Keep reduced motion fully still at command.
4. **Spend graphics time on moving shots.** Instrument GPU time for terrain, foliage, water, actors and post separately. Test two distance levels for vegetation, baked occlusion, a cheaper far bank and fewer texture reads in motion. Compare at a fixed resolution before enabling adaptation. Reject cuts that visibly pop, flatten silhouettes or erase the waterfall. Target a 30 Hz floor with p95 gaps below 40 ms in every major phase on both devices, 60 Hz as the stretch goal. Track start-up, stalls, resolution and the last fifth of each session.
5. **Shorten the review loop.** Time three clean rebuilds, then three single-material and single-action iterations. Cache unchanged Blender exports by inputs, render six contact sheets first and verify equivalence with a clean export. Aim for less than half the measured iteration time. Run matched timing alone, in alternating order, separately from captures. Before expanding into Binding Grove, run 20 minutes each on the actual S25 Ultra and ROG-14 and inspect any late decline over 10%. These are proposed next-pass goals, not results from this build.
