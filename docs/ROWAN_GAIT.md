# Rowan walk regression · Galaxy S25 Ultra

In a 7.32 second recording, the left-facing bridge walk showed a standing pose between extensions. In order, decoded frames 86, 90, 93, 96 and 98 showed standing, extension A, standing, extension B and standing. Frame 93 occurred at 1.394144 seconds. Use the private benchmark for original timestamps. Never commit the phone recording.

The four source cells have equal 40 ms durations. The first and third have identical pixels in all directions. The #109 runtime compressed a complete cycle into a single 160 ms tile. #110 corrected the cadence but retained the 10-pixel silhouette jump. The original scene tests checked layer placement and lighting. They could pass an entire walk with poor limb motion.

## Study 13 field motion

The new sheet supplies 24 walk and 16 run cels for each direction. Select a frame by distance travelled across two tiles, including the landing frame. Reduced motion holds the idle pose and omits decorative gestures while preserving travel cues. The gait browser test also blocks rowanJ.webp to exercise the previous eight-phase path. See the [character workflow](CHARACTER_WORKFLOW.md) for the native-size review.

## Required checks

1. Keep the two earlier playback orders as negative controls. Do not replace them when new art lands.
2. Run the engine tests for position, blocked steps, turns and landing. Keep the legacy sprite fallback separate from the painted walk.
3. Run the browser test on the packaged build. CI includes it in the full browser suite. The test checks the drawn pixels across two tiles in every direction at simulated 30, 50, 60, 90 and 120 Hz. These are animation-clock tests, not device performance measurements.
4. Evaluate the exported atlas and timing in AGES. Compare the run with the known failure before changing a threshold. Missing independent foot contacts leave the candidate under review.
5. Watch the same bridge at normal speed and slow motion. Check both directions, turns, single taps and stopping against a wall. Look for boot skating, cuffs detaching, cape pops, a changing face or a full-body flash. Keep the original and candidate clips alongside the report.

From Reliquary, with dependencies and Chromium installed, use an existing writable output directory.

```sh
node scripts/build-web.mjs --candidate
ROWAN_EXPORT=/tmp/rowan8 node tests/browser/rowan-gait.mjs
```

From the AGES checkout with the gait profile installed, use the same file paths.

```sh
python -m core.gait_qa --image ../reliquary/public/game/poses/rowan.webp --replay-rowan
python -m core.gait_qa --image /tmp/rowan8.png --manifest /tmp/rowan8.json
```

The timing manifest splits phase zero across the cycle boundary. It describes ideal steady travel at normal speed. The renderer advances by actual tile progress. The engine still handles input, collision, haste, scene arrival and saves. Screen positions include camera motion, so use world coordinates when measuring planted-foot drift.

Runtime cels use existing project art and hand-authored integer strokes on a 27 × 40 grid. Cache cells per decoded source sheet. All standing poses keep their original pixels. Changes to the source atlas require rechecking the hand placements. This does not change source provenance or release approval.
