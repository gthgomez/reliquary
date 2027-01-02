# Briar Road set

Open `assets/duel/briar33.blend` in Blender 4.3.2. The road, gully, oak, ruined arch, verge banks and vegetation share meter coordinates. +X points right from the command camera, +Y leads through the arch and +Z points up. Scrub frames 1–31 to see the 60° entrance swing settle into the duel. The terrain and the portal are actual surfaces, so camera movement preserves their silhouettes, overlap and perspective. The game adds the distant vista and moving water.

## Source and export

From the game checkout, regenerate the authoring master and both runtime files together.

```sh
blender -b -t 2 --disable-autoexec --python-exit-code 1 -P tools/art-lab/duel/road33.py
```

| File | Use |
| --- | --- |
| `tools/art-lab/duel/road33.py` | Terrain, local paint, lighting, camera, collision and export |
| `tools/art-lab/duel/road33_masonry.py` | Fitted voussoirs, jambs, backing, wall courses, lichen and cobbles |
| `tools/art-lab/duel/road33_nature.py` | Oak and woodland, grass, fern banks, wildflowers and arch briars |
| `assets/duel/briar33.blend` | Editable set, packed source images, named actor and contact empties, camera witnesses |
| `public/game/cinema/briar33.mesh` | Gzip-compressed interleaved triangle corners |
| `src/game/render/briar33.generated.ts` | Scene manifest, raw size and SHA-256 of the inflated mesh |

Each triangle corner carries 24 little-endian bytes. The payload starts with three position floats and two normalized unsigned short UV coordinates. Four sRGB paint bytes and three signed normalized normal bytes follow. The final byte encodes the surface. Its low two bits select the Briar Road texture, Crossing texture or solid pigment. Masks 4, 8 and 16 designate wind tips, vegetation and terrain. Blender exposes the authored corner data as `Paint UV`, `Paint Tint` and `Surface Kind`. UVs flip V on export for the browser. Terrain alpha blends clay with the painted grass bank through the verge.

The collision mesh is hidden in Blender's viewport and render by default. It describes the road grade at lower resolution and includes the two arch pier blockers. The encounter apron stays level around the three authored roots. The `Arch Threshold` empty marks the open doorway, and the separate `Encounter` empty locates the center of the exchange. These positions are stage witnesses. Individual skinned paws and boots depend on the performance.

## Review

From an AGES checkout with `GAME` pointing to the game checkout, compare the exported asset with the saved Blender scene.

```sh
blender -b -t 1 --disable-autoexec --python-exit-code 1 \
  "$GAME/assets/duel/briar33.blend" -P ages_blender/road33_review.py -- \
  "$GAME" road33-review.json
```

The stage check compares the packed corner data, source image hashes, bounds, collision floor, sockets and camera projections. The browser supplies the final warm light, animated wind, gameplay shadows, waterfall and visible action. Review the opening, Rowan close shot and command view there. Blender's source preview has its own review lighting and a simple world backdrop.
