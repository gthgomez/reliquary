# Art experiments and recovery

Use this workflow to compare a proposed change with an existing build, reproduce an older art study or diagnose unavailable artwork. Keep the current renderer and production release record intact.

For character changes, first follow the [character workflow](CHARACTER_WORKFLOW.md). Keep the same reference, role, foot anchor and gameplay scale across both builds.

## Check one build

Use the pinned Node version and Chromium. Set RELIQUARY_QA_CHROMIUM to a browser executable if the default channel is unavailable. From the game root, run the following in order.

```sh
npm ci
node scripts/build-web.mjs --candidate
npm run test:art-recovery
npm run --silent art:inventory > qa-evidence/world-art/inventory.json
node --test scripts/world-art-review.test.mjs
```

Linux verification also exercises recovery and saves the inventory after a probe-free build. The test intercepts mandatory and optional images separately. It checks that Retry unlocks Continue, that a failed optional painting leaves a playable fallback and that an interrupted offline install can recover. It checks save continuity, offline decoding and integrity for registered paintings, poses, surrounds and landscapes. Find screenshots and the report in a new folder beneath qa-evidence/world-art/recovery on each run.

The inventory uses the checkout’s revision 5 registrations, empty flags, no companions, the night Elderhall variant, lights on and ordinary motion. Use a matching build. Core, entry and optional lists overlap. Combined counts each URL once per map. The top-level count also removes duplicates between maps. These are encoded sizes for a particular selection of registered images. Use startup measurements for actual transfers or latency.

## Compare two or three builds

Build each revision separately. Retain each static directory and record the commit and build SHA-256 printed by the candidate build. Keep builds and private evidence outside the public tree. Use the same capture checkout, browser and arguments for all builds. Supply an existing parent and a new output directory.

```sh
npm run art:capture -- "$BASE_COMMIT" "$BASE_SHA256" ../build-base ../run-base elderhall crownpool --viewport=portrait --video
npm run art:capture -- "$NEW_COMMIT" "$NEW_SHA256" ../build-new ../run-new elderhall crownpool --viewport=portrait --video
npm run art:review -- ../private-review ../run-base ../run-new --reviewers=2
npm run art:score -- ../private-review ../ratings-1.json ../ratings-2.json
```

Omit map IDs for all 26 maps. Omit the viewport for portrait, landscape and desktop. Video covers the selected view or desktop in a full run. For a three-way study append the second candidate after the first. Use three reviewers for balanced three-way ordering. The first input is the baseline. Keep the entire private-review directory private and give each reviewer only their own reviewer-N folder. Do not send the private key or raw receipts.

Open index.html locally, review each scene and export ratings before closing. Watch every movement clip through before choosing a preference. The views rotate across reviewers. Record why the route, traveler, collision boundary or landmark is easier to read. Reviewers may choose Tie or Unclear. Treat media with identical bytes as controls. The scorer flags a preference for one of several byte-identical options as ambiguous. Different video encodings can still show the same movement. Ratings describe these reviewers and fixtures only.

Each receipt pins the artifact bytes. The supplied commit identifies the build by operator declaration. The harness checks saved world state, an ordinary step, framing dimensions and media integrity. It fixes the animation timestamp for stills and samples live movement separately. Canvas bounds do not prove camera or pixel equivalence. Frames from browser emulation do not establish device performance. Capture scripts use prepared saves in isolated contexts. Keep test evidence out of release approvals.

## Reproduce the art sources

Follow the [offline replay instructions](../tools/art-lab/README.md). The 99 and 100 controls and 101 and 102 AGES-assisted studies remain separate. The replay runs recipes in temporary folders. The registry and game artwork stay unchanged.

The source studies used early world recipes and simple water highlights. The current game already paints water light, atmosphere and shoreline ripples. A regression test checks highlight containment under camera offsets across the full phase cycle. The original #103 recipe line-ending fix is handled by reading pinned source bytes. The current battle input test already includes the enlarged-text fix.
