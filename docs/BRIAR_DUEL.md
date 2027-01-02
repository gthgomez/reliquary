# Emberkit and Gutterrat on Briar Road

See [the 3.1 implementation and qualification record](31-production.md) for the opening, controls, effects and test boundaries.

The revision 5 web candidate uses two skinned 3D actors in the [illustrated battle stage](BRIAR_ROAD_BATTLES.md). Two calibrated Blender sets carry the road paintings. Rowan uses hand-registered painted cels. The release approval and separate Godot port are unchanged.

| Actor | Vertices | Blended across joints | Triangles | Bones | Runtime bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Emberkit | 13,187 | 5,995 | 23,346 | 38 | 961,832 |
| Gutterrat | 10,636 | 1,571 | 19,396 | 34 | 829,512 |

## Edit the characters

Open either file in `assets/duel` with Blender 4.3.2. Each contains one armature, a weighted mesh, a linear vertex paint attribute and 24 actions. Use the Action Editor to choose a performance from the [3.1 action catalog](31-actors.md). The animals face +X with Z up. The ground is Z=0. The last key in each 24 fps loop closes the seam.

The corresponding scripts in `tools/art-lab/duel` are the procedural sources. To reproduce the editable files and the portable glTF binaries separately from any hand edits, use a scratch directory.

```sh
out="$(mktemp -d)"
for id in emberkit gutterrat; do
  blender -b -t 1 --factory-startup --python-exit-code 1 \
    -P "tools/art-lab/duel/$id.py" -- "$out"
done
```

After changing the source or editing the armature, pack the approved Blender files into the game. Keep the dense glTF interchange files out of the web bundle.

```sh
for id in emberkit gutterrat; do
  blender -b -t 1 --disable-autoexec "assets/duel/$id.blend" --python-exit-code 1 \
    -P tools/art-lab/duel/export.py -- "public/game/cinema/$id.rig"
done
```

The RD02 pack is little-endian. RD01 packs contain the original eight actions and remain readable through compatible cues. The four magic bytes are followed by three unsigned 32-bit counts for vertices, triangles and joints. Each 20-byte vertex has three signed 16-bit coordinates, three signed byte normals, three sRGB bytes, four joint bytes and four weight bytes totaling 255. Unsigned 16-bit triangle indices precede the clips in the order in `tools/art-lab/duel/actions.py`. Each of 25 frames per action stores 3×4 skin matrices followed by the mouth, chest and tail markers. Signed 16-bit positions and transform coefficients use units of 1/4096. The exporter rejects excessive influences and overflowing values. Regenerate both packs if the format changes.

## Playback and verification

`duel-rig.ts` samples the adjacent poses and applies linear blend skinning. `duel-raster.ts` places the bind pose in a stable orthographic camera, projects the animated mesh and its sockets together and lights the vertex paint. WebGL2 draws the triangles into small transparent canvases. If unavailable, the software depth buffer draws the same geometry with an ink edge. Missing or malformed models leave the illustrated actors usable. Optional requests start at encounter preparation. The PWA precaches the packs with content integrity.

At normal speed the two actors launch Nip and Strike at 130 ms, make contact at 300 ms and settle by 580 ms. Knockout lasts 640 ms. Cinder releases at 240 ms and lands at 500 ms. The presentation controller publishes those events and owns all retiming, including Fast and Instant. Damage, accuracy, costs, rewards and capture still come exclusively from the battle session. Reduced motion holds the camera and poses still.

AGES sampled the source loops and registered orthographic camera studies, measured motion and checked the sprite recipe round trips. Separate comparisons checked skinning, foot placement, sockets and the CPU rasterizer against Blender. The side-camera silhouette check is insensitive to many lighting errors and cannot judge acting or the gameplay camera.

```sh
node --experimental-strip-types --test src/game/render/duel-rig.test.ts src/game/render/battle-director.test.ts
export RELIQUARY_ELDERHALL_CANDIDATE=1 VITE_ELDERHALL_CANDIDATE=1
node scripts/build-web.mjs --candidate
export RELIQUARY_QA_CHANNEL=chromium
node tests/browser/battle-duel.mjs
RELIQUARY_DUEL_PATH=cpu node tests/browser/battle-duel.mjs
RELIQUARY_DUEL_PATH=painted node tests/browser/battle-duel.mjs
```

Set `RELIQUARY_DUEL_PATH=gpu` on a WebGL2 browser to require accelerated draws. The browser test enters from a local level-five save and controls the random draws. It uses normal actions, checks both HP values and MP, and confirms victory. The painted case deliberately delivers truncated packs. Inspect a portrait layout, missed contact, binding, a forced replacement and a reduced-motion turn by eye when changing the framing.

## The road performance

Use Node 24 and Blender 4.3.2. The playable baseline is 7dc60eb. Keep the entry, idle, contact, projectile, counter, knockout and pact in the same browser save. Compare a full turn and inspect the least readable frames. The reference's entrance at 35–46 seconds, attack at 57.8–59.3, counter at 59.6–61 and fall at 79–83 are useful timing comparisons. Keep the recording and personal evidence out of source control.

Run from the repository root to regenerate both road setups and inspect the camera mapping.

```sh
blender -b --factory-startup --python-exit-code 1 -P tools/art-lab/duel/road.py -- /tmp/road.blend
git diff -- src/game/render/road-mesh.generated.ts
```

The WebGL road pass projects the two paintings onto separate Blender meshes for the valley, track, banks, wall and arch. Keep the camera near the original projections. A free orbit would expose missing rear faces. A direct painting is cheaper at rest. Software fallback uses a projected road strip and a cached distant focus layer. Foreground grass, petals and insects run on the scene clock. Actor rigs composite separately. Check foot contact, the tail against Rowan's face, the arch edge, and the camera return after a pounce.

The new AGES acting check measures joint motion relative to its parent. Run it against the actual saved idle loop, then compare the exported RD02 at the gameplay angles. A passing side view can still hide an eye. Use a new output path each run.

```sh
out=$(mktemp -d)
blender -b -t 1 --disable-autoexec assets/duel/emberkit.blend --python-exit-code 1 -P "$AGES_ROOT/ages_blender/acting.py" -- --controls ear.L ear.R lid.L lid.R head tail.7 --out "$out/fox.json"
blender -b -t 1 --disable-autoexec assets/duel/gutterrat.blend --python-exit-code 1 -P "$AGES_ROOT/ages_blender/acting.py" -- --controls whiskers.L whiskers.R eye.L eye.R head tail.07 --out "$out/rat.json"
```

Rowan holds the sigil. At normal pace the road ritual reserves 2750 ms. Up to three pulses precede the outcome at 2200 ms. The presentation controller commits the existing session result exactly once. Fast, instant, skip and reduced motion keep their original shortcuts. The web candidate integrates the original Motif Atlas cues from [The First Promise](SOUNDTRACK.md), including the field-to-wild transition.

Run the browser checks above plus the following after the candidate build.

```sh
RELIQUARY_PACT=1 node tests/browser/battle-duel.mjs
```

This branch test watches the actual sprite-sheet draws and the in-game results. Common fails, Nip lands, and Thorn succeeds. On a touch screen select the sigil, then confirm. Compare the acceptance shot in portrait and landscape. Verify text clipping, walking up to the encounter cold, recharge after a miss, silent skip and ten seconds of idle. Browser emulation cannot qualify frame pacing, GPU memory or thermals on physical hardware.
