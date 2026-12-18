# Binding Grove regression checks

The existing natural starter journey runs these checks for each starter in the Hollowmere CI job. Use Node 24, the lockfile dependencies and Playwright Chromium. Run from the repository root, in order.

```sh
npm ci
npx playwright install --only-shell chromium
node --test scripts/grove-regression.test.mjs
npm run build:web
npm run verify:web:runtime
node tests/browser/natural-starter-progression.mjs
```

Run the platform suite separately. Its build tests replace the static output. To test an isolated copy, set RELIQUARY_STATIC_ROOT to that build's absolute static directory. RELIQUARY_QA_CHROMIUM can point to an existing compatible browser. Set RELIQUARY_NATURAL_STARTER_ONLY to emberkit, mirewhelp or briarling to isolate a route.

The phone-sized journey walks across row seven before choosing. It checks that walking grants nothing, declines and retries for Emberkit, checks the first pact and rewards, wins a battle and verifies a fresh save after Continue. Save data is read through browser storage. The tests do not inject a party or teleport the player.

The temporary draw observer tracks the 160 by 48 ritual stamp as it enters the terrain cache and follows the canvas used for the pan. It checks position, nearest-neighbor scale, integer crop coordinates and all 9,016 opaque destination pixels. Transparent edges depend on the underlying floor. Foreground actors and the final UI require separate screenshot review. When the art changes, inspect the approved master and actual gameplay first. Independently recompute its SHA-256 and scaled opaque coverage, then update the pinned expectations with that review.

The manifest in qa-evidence/natural-starters records actual terrain draw counts and p95 and maximum gaps in milliseconds. The default 250 ms ceiling is a coarse hang guard on shared runners. Set RELIQUARY_GROVE_MAX_GAP_MS for a calibrated device, such as 70 on a quiet benchmark host. This measures time between observed ground draws, including scheduling delay. It cannot establish GPU time or input latency.
