# Bramble raster sources

The owner-approved 1280 × 720 image attached to the **Bramble Canonical Artwork Recovery & Visual Fidelity Campaign** is the visual authority. Its full-body dance and inset portrait informed the reference-conditioned master directly. The attachment was available as visual input and for visual comparison. Archival of the original file, checksum and exact crops requires the original file bytes. The PR #80 reference sheet is a historical record of the superseded design.

These high-resolution, editable PNG sheets use a solid cyan matte. `master.png` holds the three-quarter dance, neutral, front, profile and rear poses and the separately composed joyful bust. `gestures.png` supplies the dance and resting poses. `walk.png` supplies the directional steps, including opposite lead feet in the front and rear views. `motion.png` provides planted profile phases and open-eye and speech keys. `portraits.png` and `surprised.png` provide the remaining emotional variants. The source plates retain unused alternatives for future editing. The project license applies to the replacement artwork. [License](../../../LICENSE)

| Source | SHA-256 |
| --- | --- |
| `master.png` | `6c5107fff24c8edc890a1c56caf20db9aa518b85c92ea70469fbd622241d51d0` |
| `gestures.png` | `0f4b187aac7ca73840439a9e1a668a7a0fe37cdb661af820fc1bb0730e95fd61` |
| `walk.png` | `9bd4406b65bb8b6e4fb0b62365f24a52ee83da3133d0a7d406a015f8f35c511e` |
| `motion.png` | `b9cb7c607c5eaac9b41f2f130bd046e16febff0ba42258050b25896e5c3da32f` |
| `portraits.png` | `b956b790fc2fd83d938443f841303517cc59249760fb1f0dccbf1487e3854a77` |
| `surprised.png` | `82ae87e3ddc1b72b5a6ff4ed39a682d93b17dc8c0a9091db71f1316610a6d54c` |

From the repository root, run with Python 3.10+ and Pillow.

```sh
python assets/bramble/draw_bramble.py
python assets/bramble/verify_bramble.py
node --test scripts/bramble-art.test.mjs
```

The packer isolates components, aligns the feet and applies a shared grade. It packs indexed PNGs with binary alpha. The 48 × 44 cells render at native logical size with foot pivot `(22, 42)`. The 40 × 44 fit squeezes the lifted paws and oval tail. A 64 × 59 source sampled back to the same logical height contributes very little detail at the game's normal scale. The selected 48 × 44 cells preserve the wider silhouette and keep a transparent border around all raised poses. The dialogue busts use 240 × 312 canvases with a consistent bottom edge. [Character sheet](../bramble-reference-sheet.png) · [Palette](../palette.png)

Qualify art changes visually against the owner's original image at a matched display scale. Review the same cap curve, brim, leaf lobes, split muzzle, paired teeth, broad body and crosshatched tail in the master, live game and animated playback. Check the mobile dialogue with both landscape and enlarged text. The tests establish alignment, timing, frame coverage and palette discipline. Visual acceptance belongs to the owner.
