# Pose clearance and releases

The owner confirmed the first 21 finished WebP sheets were made with AGES and ChatGPT using owned or permitted inputs and authorized their inclusion in this public repository on 18 December 2026. This covers those exact finished files. The subsequent [public game release decision](MAIN_RELEASE.md) covers website use. Private inputs and commercial permissions remain separate. The source kits were not independently inspected. The original entries identify the private owner record. The production entries hash the public decision file with LF endings.

The [Study 13 decision](MAIN_RELEASE.md#study-13--december-26-2026) added four finished sheets on December 26. Those eight appended repository and production entries refer to the digest of the private decision record. Preserve the original 42 entries and all later decisions.

## Record a decision

Keep the original AGES preview receipt and the package digest intact. Use the governed AGES admission and export process for new production assets. Inspect the original inputs and applicable permission for the requested use. Store private evidence outside this repository. After an authorized review, append a decision in assets/living-world/pose-clearance.json using the AGES ages.clearance.v1 format. Bind the project, asset stem, package digest, exact output SHA-256, one scope, reviewer ID, private evidence digest and UTC timestamp. Decisions for the same tuple must be strictly chronological. Append a revoked decision to withdraw permission. Recheck changes to either the package or the file. Never edit out a revocation.

The ledger is an audit trail. A digest does not authenticate the reviewer. Require trusted review of the workflow, verifier and ledger on protected branches. A public PR already exposes its files, so verify repository permission before pushing new art. Keep unresolved materials private. Run the following with the repository's pinned Node version.

```sh
node --test scripts/check-pose-clearance.test.mjs
node scripts/check-pose-clearance.mjs --history ../trusted-base
node scripts/check-pose-clearance.mjs public-repository
node scripts/check-pose-clearance.mjs production
node scripts/check-pose-clearance.mjs commercial
```

Use a separate trusted checkout of the target branch for history. Both legacy targets predate the ledger. The initial 21 owner-reviewed entries are pinned for their first adoption. Later histories must preserve the entire prior prefix. The production check requires public and production decisions. Commercial use adds a third decision. Missing permissions fail the corresponding check.

## Publish from main

Vercel must track `main` as the production branch with automatic domain assignment and Git system variables enabled. The old `production` branch is inactive. Keep changes on feature branches until PR checks and preview review pass. Every push to `main`, including a direct push, triggers a production build. Vercel can publish before GitHub finishes post-merge tests.

The distribution job checks ledger history and builds the proposed merge with production settings. Vercel independently runs `npm run build:web` on the merged commit. It requires the main ref and full commit SHA, verifies pinned world geometry and art, checks source and emitted sheets and rejects browser-test controls. A failed build keeps the previous deployment live.

The build log records the main commit and runtime SHA-256. The baseline artifact hash still applies to standalone release builds. Each main merge accepts new code without repinning the whole bundle. Changed world geometry, portraits or governed art still need matching approvals.

Check the deployment's Git SHA against main and confirm [the public site](https://reliquary-dusky.vercel.app/) points to that deployment. Check a fresh load and an existing save. An open session may continue using the cached build until the update activates.

For a regression, roll back to a known good deployment in Vercel and revert the offending change through a PR. Rollback can pause automatic assignment. Verify the fixed main deployment and promote it to restore automatic updates. Recheck the public domain afterward.
