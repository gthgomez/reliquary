# Emberkit and Gutterrat on Briar Road

The revision 5 web candidate uses two skinned 3D actors in the [illustrated battle stage](BRIAR_ROAD_BATTLES.md). The floor, ruins, trees and Rowan still come from the painted cast. Field movement, the other species, the Godot port and the release approval are unchanged.

| Actor | Vertices | Blended across joints | Triangles | Bones | Runtime bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Emberkit | 14,573 | 7,376 | 24,686 | 38 | 625,592 |
| Gutterrat | 10,369 | 1,602 | 18,186 | 31 | 468,912 |

## Edit the characters

Open either file in `assets/duel` with Blender 4.3.2. Each contains one armature, a weighted mesh, a linear vertex paint attribute and eight actions. Use the Action Editor to select idle, cast, strike, recoil, defeat, victory, run or bind. The animals face +X with Z up. The ground is Z=0. The last key in each 24 fps loop closes the seam.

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

The RD01 pack is little-endian. The four magic bytes are followed by three unsigned 32-bit counts for vertices, triangles and joints. Each 20-byte vertex has three signed 16-bit coordinates, three signed byte normals, three sRGB bytes, four joint bytes and four weight bytes totaling 255. Unsigned 16-bit triangle indices precede the clips in the order above. Each of 25 frames per action stores 3×4 skin matrices followed by the mouth, chest and tail markers. Signed 16-bit positions and transform coefficients use units of 1/4096. The exporter rejects excessive influences and overflowing values. Regenerate both packs if the format changes.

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
