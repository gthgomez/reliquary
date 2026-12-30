# Local Elderhall and Grove comparison

Use Node 24 and the candidate art packs. Keep the private files outside the repository and outside the served folder. In the matching AGES checkout run the following with the original Godot archive and a new output path.

    python -m ages_blender.five_marks /path/to/Reliquary-Five-Marks-Godot.zip /path/to/marks.json

In a clean Reliquary checkout run the following in a POSIX shell.

    npm ci
    RELIQUARY_ELDERHALL_CANDIDATE=1 npm run build:web:test
    python -m http.server 8091 --bind 127.0.0.1 --directory .vercel/output/static

Open http://127.0.0.1:8091/?rowan=compare using a fresh browser profile and start a new journey. Use localhost via USB port forwarding for a phone. Web Crypto requires a secure context.

- Load Marks accepts the generated JSON. It switches on the baked chest animation, processed walk, cottage, ruined north gate and animated Grove emblems. Check occlusion near the cottage and arch, then visit the Grove and open a treasure chest. The gate keeps its original collision geometry. This is a sprite comparison, with no new rooms or live GLB rendering.
- Load V16 accepts k14/game/v16.png from the extracted Study 14 archive. When selected, it overrides the Marks walk. Disable both to return to J. Running, interaction and idle stay on J. Compare stops, turns and consecutive steps on the same path with reduced motion off.
- Motion reduction freezes the emblems and retains the standard walk. The current game uses four cardinal directions, 24 timing slots and a 27 × 40 pixel crop. The V16 atlas reuses 18 poses per heading.
- Both controls read files locally and verify SHA-256 before decoding. Reload to release the decoded images. Use a clean reload without these images for baseline memory tests. Switching the artwork does not change journey state. Normal gameplay can still save.

Never publish the test build or the local files.

## Check the private artwork locally

Run `node tests/browser/study-placement.mjs ../marks.json` with Playwright Chromium installed. The check loads the verified pack in a local browser, compares the cottage doorway to its entry tile and samples both lanes through the arch. It also checks that turning off the study restores the original frames.

For the optional timing recorder, use the matching AGES checkout and run `python -m ages_blender.playtest ../reliquary` there. Open the loopback URL it prints. The server preserves the exact offline game shell. The recorder loads only on a browser-test build with both `rowan=compare` and `timing=1`. The test probe includes retained private RGBA pixels in its estimate even after a comparison is switched off.

For the optional full chapter route, set `RELIQUARY_MARKS_FILE` and/or `RELIQUARY_V16_FILE` to the private paths in the shell running the test. With the AGES server running, use `VITE_ELDERHALL_CANDIDATE=1 node scripts/chapter-one-qa.mjs 'http://127.0.0.1:8091/?rowan=compare&retro=hybrid' ../private-chapter`. The route reselects the requested artwork after reloading. Keep its screenshots private. Leave the two file variables unset for normal browser tests.
