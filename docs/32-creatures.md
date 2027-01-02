# Reliquary 3.2 creature surfaces

Emberkit's sable saddle, copper flank, cream throat and flamelike tail now read as separate paint masses. Gutterrat has a lower, rounder silhouette, coarse umber guard hairs, smaller ears, pale incisors and a ringed tail. The two species no longer use arrays of raised triangles to represent body fur. Paw contacts, jaw hinges, eyes, whiskers and sockets retain their own controls.

The Blender recipes join closed coat volumes at the neck, rump and shoulders. They soften the surface, reduce triangles and transfer pigment and up to four normalized joint influences back from the source volumes. Directional paint and shallow relief follow the binding mesh through each clip. The silhouettes and the resulting weights stay editable in Blender. Source loops, cue frames, the RD02 action catalog and mouth, chest and tail sockets are preserved.

| Actor | Vertices | Triangles | Rig bytes | Bones | Blender poses checked |
| --- | ---: | ---: | ---: | ---: | ---: |
| Emberkit 3.1 | 13,187 | 23,346 | 961,832 | 38 | |
| Emberkit 3.2 | 9,149 | 17,994 | 848,960 | 38 | 600 |
| Gutterrat 3.1 | 10,636 | 19,396 | 829,512 | 34 | |
| Gutterrat 3.2 | 9,718 | 19,076 | 809,232 | 34 | 600 |

## Reproduce

Run from the Reliquary root. Use a fresh writable temporary directory for each actor so generated files stay separate from the committed masters until review.

```sh
for actor in emberkit gutterrat; do
  scene=$(mktemp -d)
  blender -b --factory-startup --disable-autoexec --python-exit-code 1 \
    -P "tools/art-lab/duel/$actor.py" -- "$scene"
  blender -b --disable-autoexec --python-exit-code 1 "$scene/$actor.blend" \
    -P tools/art-lab/duel/export.py -- "$scene/$actor.rig"
done
node --test src/game/render/duel-rig.test.ts src/game/render/duel-ground.test.ts
```

Use the AGES duel reviewer on the exact Blender master and exported rig. Include the coat helper, species recipe and exporter in the dependency fingerprint. Preserve the 3.1 rig and put it through the same runtime camera, stance, viewport and lighting as the candidate. The matched comparison used command, profile, landing or challenge, and cast or acceptance samples.

The first 3.2 pass removed the body feathers but exposed hard boundaries at the shoulders and neck. The current build fuses these surfaces and paints narrow irregular marks over the unified volume. Eyes and mouths remain readable at the close cameras. The broad smooth volumes and silhouette still differ from Rowan at the Mill's hand-painted fur. The test renderer preserves those differences for review.

Both Blender recipes reproduced byte-identical RD02 packs in a fresh output directory. Twelve focused Node tests passed. AGES checked all saved vertices, triangle indices, paint and joint weights, plus 600 sampled poses and three sockets per character. A small local software-raster sample with the same camera and warmed alternating batches measured Emberkit at 3.12 ms and 2.00 ms per frame for 3.1 and 3.2, respectively. Gutterrat measured 2.99 ms and 2.24 ms. These timings describe only one actor's software raster on the development host.
