# Reliquary art workflow qualification

Recorded on 2026-12-05 before candidate artwork was inspected. The provisional shared baseline is Reliquary `28d4558fc6405dcab28a4f54167195adabea40ee`. Preserve the existing workflow's actual start, working branch, provider/model, budget, reference access, scope and delivered revision when the control owner confirms them. Freeze each arm by commit and verified build digest. Keep the independently playable arms in separate PRs and leave the release approval untouched. If the control uses a different baseline or task, report its original work as observational. Compare matched work separately when both workflows can run the same brief on the same baseline. Keep that distinction in the results.

## Art brief and capture

Create original environment art in Reliquary's existing pixel-art perspective and pixel density. Preserve the map of record, routes, collision, anchoring, visible creatures and NPCs, interaction affordances, progression and the game interface. Use the same applicable visual references, target locations and acceptance criteria for both arms. Record access or process differences. Use the canonical 22-image reference pack privately during brief development and review. Preserve the original compositions and copyright markings inside the private materials. Record missing references and leave the fidelity score unavailable when reviewers lack the applicable source images.

Use Elderhall, Binding Grove, Briar Road, Wildwood, Crownpool and Mirefen as the initial production and capture set. Use Autumn Sanctuary, Ashvale Manor and Reedcrypt Intake as holdouts for a later run using the locked workflow, with the first output and any subsequent repairs distinguishable. Keep only scene and viewport pairs present in both arms in the primary comparison. Include additional art and maps as separately identified evidence. Freeze any selection rule and justification before scoring.

Capture the main baseline and each arm with the same released-style, probe-free shell, browser/version, ordinary input, map fixture and facing, world time, camera/render settings, and viewport. Use Chromium emulation at 390 × 844 portrait and 844 × 390 landscape, and Chromium at 1280 × 800 desktop. Use browser zoom 100%, DPR 1, the default immersive camera, no custom visual filters, and the same motion preferences and deterministic encounter-neutral random stream for the art route. Wait for artwork and controls to load and transient startup overlays to clear. Retain the full playable game viewport, a short clip with ordinary movement where permitted by geometry, and a receipt binding build, fixture, rendering conditions, capture checks, and file checksums. Keep the fixtures labeled as prepared saves. Qualify natural progression, collisions, interactions, historical saves, offline recovery and physical devices on their own evidence. Preserve failures and mismatches and exclude affected pairs from visual scoring.

## Blinded review and scoring

Recruit at least two independent reviewers who did not create either arm. Supply the relevant reference images through authorized private access and the same high-level art brief and scene objectives. Give each reviewer an independently randomized order of anonymized screenshot and clip groups. Preserve scene identity and viewport while withholding build names, hashes, filenames revealing provenance, baseline/arm labels, cost and engineering notes. Lock individual scores and visible-defect notes before revealing the identities. Mark absent criteria and missing or unmatched scene pairs explicitly. Keep the code key and original receipts separate from each reviewer packet.

| Criterion | Weight |
| --- | ---: |
| Reference style fidelity | 25% |
| Environmental composition | 20% |
| Artistic detail | 15% |
| Cross-location consistency | 15% |
| Lighting and atmosphere | 10% |
| Gameplay readability | 10% |
| Animation and environmental life | 5% |

Use 1 through 5 for each criterion. A 1 means major visible deficiencies, 2 means several unresolved deficiencies, 3 meets the brief with visible limitations, 4 meets it with minor deficiencies, and 5 means the scene fully meets the visible criteria. Link each low score or disagreement to a concrete detail in the capture. Score cross-location consistency once per arm across the matched locations and use moving playback for animation. Average scene ratings within each reviewer and criterion, giving each matched location equal weight after averaging its viewports. Normalize ratings with `(rating − 1) / 4 × 100`, then apply the weights. Calculate the per-reviewer Arm B minus Arm A difference and report the differences and their mean in points, with individual ratings and disagreement notes. Report baseline comparisons separately. Leave the overall score uncalculated if a required criterion lacks evidence. Use image similarity and automated checks as diagnostics only. Consider an arm eligible for an adoption recommendation after it passes the relevant gameplay and artifact checks. Report inconclusive results when the measurements or sample are insufficient.

## Engineering and economics

For each arm record elapsed time from brief to first accepted playable build, measured active effort and its measurement method, provider/model, generated requests and returned images, rejections with reason, manual correction count and duration, cost with currency and source, accepted asset and scene counts, integration failures, and gameplay defects. Retain the accepted source, intermediate assets, generation lineage and deterministic export instructions. Repeat packaging from those exact sources and compare the runtime digests. Report missing measurements as unavailable. Separate initial reusable AGES development and evaluation setup from recurring authoring and integration. Divide recurring time and actual generation cost by accepted assets and scenes only where those denominators are positive.

Count generated binary files and bytes, hand-authored Reliquary integration code, reusable AGES code and tests separately. Measure baseline-to-candidate runtime and offline-cache bytes, startup to controllable world, input-to-visible travel and frame interval percentiles on the same machine with alternating run order. Keep raw results and browser errors. Report the balance of retries, exclusions, environment differences and regressions in each arm. Compare model, budget, objectives and reference access after locking visual scores. Preserve unmatched results as observational evidence and avoid causal conclusions when confounds remain.

## Reproduce captures

Use Node 24 and install locked dependencies in the capture checkout and each source checkout with `npm ci`. The Playwright recorder needs `npx playwright install ffmpeg`. Install Playwright Chromium with `npx playwright install chromium` or point `RELIQUARY_QA_CHROMIUM` at the same Chromium executable for every arm. Build each locked revision in a clean, isolated checkout, then use its logged artifact SHA-256 and its static tree with the capture checkout. Retain the build log and source commit with the original receipt. The capture runner verifies the artifact digest, served shell and client bytes, framing, matching save and real key or touch step. It records a desktop clip for each scene, including the step through the world, and raw animation callback intervals. Those intervals measure the browser animation callback cadence in an instrumented run. Use a repeated balanced benchmark for comparisons of runtime performance.

```sh
# In each source checkout
node scripts/build-web.mjs --candidate
node scripts/assert-production-web-shell.mjs

# In the common capture checkout, using each isolated build's SHA and static tree
node tests/browser/art-workflow-capture.mjs "$SOURCE_SHA" "$ARTIFACT_SHA" "$STATIC_ROOT" "$NEW_EVIDENCE_DIR"

# After all three arms have passed the same capture matrix
node tests/browser/art-workflow-blind-packet.mjs "$MAIN_EVIDENCE" "$ARM_A_EVIDENCE" "$ARM_B_EVIDENCE" "$NEW_PRIVATE_REVIEW_DIR"
```

The capture command also accepts map IDs after the evidence directory. Use the same IDs in both candidate runs for a narrower matched scope. The packet can use matching samples from a wider baseline capture. Share only each reviewer's numbered subdirectory with that reviewer. Keep `private-key.json`, the original receipts and the canonical references in authorized private storage. Give each reviewer independent access to the applicable references and retain individual score sheets before using the key.
