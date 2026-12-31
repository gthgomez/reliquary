# First road landmarks

The gate belfry, pennant pendant, road beacon and milestone are original Blender geometry. The game draws them as a single optional strip in the painted world. The game owns the lighting, pact colors, visibility and interaction rules. A failed or malformed image leaves the existing scenery and interactions available.

## Rebuild the strip

Run from the repository root using Bash, Blender 4.3.2 and ImageMagick. Keep intermediate files outside the project. Cycles uses CPU rendering with 24 samples. Individual pixel values may vary across builds.

```bash
out=$(mktemp -d)
blender --factory-startup -b -t 4 --python-exit-code 1 -P tools/art-lab/first-road.py -- "$out"
frames=("$out"/{belfry,pendant,beacon,milestone}.png)
```

The review build used the optional AGES Studio bridge and Godot 4.8 to check each 224 × 224 render before packing. With those external tools available, set `STUDIO` and `AGES` to their checkout directories and run this step. Check the four receipts for zero different visible pixels. Without the bridge, keep the direct render list above. Neither tool is a web dependency.

```bash
for id in belfry pendant beacon milestone; do
  python -B "$STUDIO/tools/ages_bridge.py" --ages "$AGES" --image "$out/$id.png" \
    --asset-id "road_$id" --out "$out/check_$id"
done
frames=("$out"/check_{belfry,pendant,beacon,milestone}/godot/assets/sprites/*/sprite-sheet-native.png)
```

Pack in the order used by `src/game/render/first-road.ts`. The checked-in image contains four 96 × 96 cells.

```bash
convert "${frames[@]}" -background none +append -filter Lanczos -resize '384x96!' \
  -define webp:lossless=true "$out/first-road.webp"
identify "$out/first-road.webp"
```

## Review in the game

Compare the result with `public/game/waymarks/first-road.webp` before replacing it. Use `node scripts/build-web.mjs --candidate` for a local review build. Check the gate roof seam, the branch above the three pennants, the sign on the approach to the cart, and the lit lamp after rescue. Repeat with Close camera enabled, with reduced motion, and with the sheet request blocked. Confirm that the character and approach paths stay readable. A successful import does not test these conditions.

The touch scenario in `tests/browser/field-choices.mjs` needs the browser-test build. It exercises the saved camera preference, direct partner taps and the optional encounter. The three chapter journeys separately exercise the normal path. Follow the existing release approval process for production.
