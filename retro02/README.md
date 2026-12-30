# Elderhall resource comparison

This separate static QA entry is for local play on Node 24. It never opens a writable journey. The public game ignores profile overrides. Local browser-test builds and the comparison below enable them. This field trial is scoped to walking and conversation in the village. Use Reset to leave unsupported battle, shop or menu states.

1. Install the locked game dependencies, including Zod. Use a clean checkout with both Elderhall art packs.
2. Prepare the AGES trial directory with profiles.json and overlay/game from the exact same artwork. The builder checks digests, rejects mismatched inputs and writes to a new directory only. Do not put the output in the production site.
3. From the repository root run the following, substituting your input and output paths.

       node retro02/build.mjs ../field-output ../trial
       python -m http.server 8089 --bind 127.0.0.1 --directory ../field-output

Open http://127.0.0.1:8089/ and switch profiles using the links. Alternatively open baseline.html, ds.html, psp.html, mobile.html or hybrid.html through that local server. Keep local QA pages off production servers.

| Profile | Difference from the existing game |
| --- | --- |
| Baseline | Original frame and scene retention |
| DS | One reusable surface for the current Rowan pose, two clips per resident and verified smaller indexed PNGs |
| PSP | Evict more distant optional layers while protecting required art and aliases |
| Mobile | Sample far idle poses less often and adjust ambient rendering under sustained frame pressure |
| Hybrid | Combine all three |

The DS and PSP labels describe techniques, not console emulation. The memory readout estimates image and cached crop bytes only. Select a profile, walk left and right, return to the same tile, then check window.retro02.state() in local QA. Repeated map changes can trade less retained art for extra decodes.

## Replay

Run the TypeScript engine tests using the project's Node runtime with VITE_ELDERHALL_CANDIDATE=1 and VITE_RELIQUARY_BROWSER_TEST=1. RELIQUARY_TEST_PROFILE selects a profile in engine-qa.test.ts. The working-set model runs via node scripts/retro-residency.mjs with the candidate flag.

The two optional probes below use @napi-rs/canvas on the Node module path. Run with an existing output folder for results. Repeat with each profile and a second size such as 980 640.

    node retro02/render.cjs hybrid ../field-output ../results
    node retro02/check-build.cjs ../field-output http://127.0.0.1:8089 hybrid ../results 393 520

The renderer uses fixed input and frame intervals. The module check supplies DOM adapters and actual HTTP-loaded image pixels. Neither probe validates browser layout or phone performance. Check those separately, including visibility changes, touch cancel and transitions.
