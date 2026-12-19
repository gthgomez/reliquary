# Pose clearance and releases

The owner confirmed the first 21 finished WebP sheets were made with AGES and ChatGPT using owned or permitted inputs and authorized their inclusion in this public repository on 18 December 2026. This covers those exact finished files. Private inputs, commercial permissions and live release approval remain separate. The source kits were not independently inspected. The private owner record is identified by the evidence SHA-256 in each entry.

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

## Operate the branches

- Run tests and preview builds on feature branches. GitHub CI verifies main without treating it as a production build. Automatic Vercel Git deployments from main are disabled by vercel.json.
- Keep production anchored to the last accepted commit until a release is qualified. Configure Vercel Production branch tracking to production before the first promotion. Verify both project settings and branch protections independently. Branch creation alone does not configure hosting.
- Review a release PR against production. Run the distribution job, platform, gameplay, offline transition and rollback tests. Check physical devices, record the approved world and exact production artifact separately and inspect the emitted sheets with the production checker and --built. A Vercel production build requires the production Git ref.
- After a separately approved release, verify the served revision, cache manifest and save continuity. On regression restore the last approved deployment and verify the recovery before another promotion. Do not promote an unqualified preview.
