# Elderhall environment candidate

This is a historical record. For current deployment and rollback steps, see [Publish from main](POSE_CLEARANCE.md#publish-from-main).

This document records the Elderhall candidate and its release requirements.
Pack 0.4.0 uses new, original pixel drawings for the cottage, guild hall, shop,
roofed well, tree and gate. The source script draws on blank canvases from the
written visual direction and the existing scene geometry. The six stable asset
IDs retain their `-reference` suffix, dimensions, anchors and render sizes.
`assets/elderhall-candidate/manifest.json` records the drawing source and each
PNG's SHA-256. No AGES engine source, unverified reference, or generated master
is needed to reproduce these six drawings.

The previous pack's six reference-conditioned landmarks were replaced because
the original reference and rights evidence could not be recovered. See
[`ASSET_PROVENANCE.md`](ASSET_PROVENANCE.md) for the separate historical hashes
and unrelated legacy artwork. The replacement bytes need their own visual
qualification. Production remains subject to the documented release gates.

## Build and verify

* A Vercel preview build includes the candidates. Locally, run
  `RELIQUARY_ELDERHALL_CANDIDATE=1 npm run build:web`.
* The public release revision is pinned in `scripts/elderhall-release.json`.
  Production ignores the preview override and serves the checked-in selection.
* The static build checks the emitted map and renderer modules, bundled save
  revision, exported asset hashes, and Workbox entries. CI runs the static
  runtime gate and offline entry on a revision 5 build without test controls.
* `node --test scripts/elderhall-pack.test.mjs` verifies hashes, decodability,
  manifest identity, provenance field structure, selected export paths and
  the actual atlas cell edges. The six original landmarks also bind their
  drawing source.
* To reproduce the six original landmark PNGs, run
  `python scripts/draw-elderhall-landmarks.py --out path/to/output --preview`
  with Python 3 and Pillow 10.4.0. Compare the PNG digests to the manifest.
* The pack is supplied by AGES as `ages.environment-pack/1`. Re-export it in
  AGES, replace `assets/elderhall-candidate/`, validate with
  `ages environment-pack-verify assets/elderhall-candidate --json` (private AGES
  checkout) or `node --test scripts/elderhall-pack.test.mjs`, then build a
  preview. AGES validates the environment pack. Reliquary selects the required
  environment art plus the inn and checks the separate seven-character portrait inventory.

The pack records source image dimensions, anchors and authored render sizes.
`src/game/render/elderhall-visual.ts` explicitly applies scene-scale choices
to those values. Collision is owned by the game map, not the source art: the
gate uses two separate solid post rectangles and an open center, while the
well and buildings retain their existing footprint sizes. The preview moves the
well, Maren, the green tree and a villager to recompose the village. Its gate
posts are at (9, 6) and (12, 6), the guard is at (13, 7), and the sign is at
(14, 4); the revision 2 map retains its coordinates. World
revision 5 relocates older saves,
including revision 4, only when a new solid footprint makes their position
invalid; valid positions and the rest of the save are preserved. The revision 2
rollback build recognizes revision 5 saves and offers to export them.

The exploration camera can use more portrait height while leaving a separate
touch-control band. It keeps the authored tile scale and caps the visible
height against the map; dialogue, menus, battles and landscape keep their
existing layouts. CI captures multiple browser viewpoints, while physical-device
checks and subjective visual review remain necessary.

The candidate terrain bake shapes road edges and well paving while retaining
tile movement. Binding Grove uses the same atlas family with woodland tones.
The objective summary opens the Lantern reading panel, and the gate uses a
local silhouette cue where opaque art covers the player.

These historical Chrome captures compare revision 5 before and after polish
with the previous landmark art. They use fixed positions for framing. The
natural journeys exercise the same locations through the game's controls.
[Terrain and thresholds](evidence/elderhall-final/terrain.webp)
· [Gate, objective and Maren](evidence/elderhall-final/readability.webp)

The title prepares Rowan’s cottage or the location in the current save. Each
scene waits for its own required art and offers a targeted retry when a resource
fails. The renderer also has fallbacks for the well, houses, tree and gate
posts. The replacement gate and other landmarks still
need visual review at multiple camera positions and device sizes. The pack
does not certify reference fidelity, gameplay, accessibility, licensing or
commercial readiness merely because its structural checks pass.

## Promotion and rollback

The repository owner delegated the final artwork decision and authorized
production promotion after qualification. Record the decision as delegated
agent acceptance. Include the reviewed artwork, provenance, installed
Android results, visual evidence, and exact candidate commit in the release
record. Record the digest of the qualification artifact built without browser
probes. Update `scripts/elderhall-release.json` to revision 5 with an
`approval` object containing `evidence`, `candidateCommit`, `manifestSha256`,
`worldSha256`, `portraitsSha256`, and `artifactSha256`.

The world digest covers Elderhall, Binding Grove and four village interiors,
including prop layouts, collision and warps. The artifact digest binds served
files including the JavaScript, styles, images and offline worker. Diagnostic
source maps are verified separately by the build. Use a normal `npm ci` in
the qualification checkout so the emitted dependency paths match CI and Vercel.
Produce the digests from the accepted checkout with Node:

```sh
RELIQUARY_ELDERHALL_CANDIDATE=1 npm run build:web
node --input-type=module -e '
  import { approvedElderhallDigests, elderhallArtifactDigest } from "./scripts/elderhall-release.mjs";
  console.log({
    ...(await approvedElderhallDigests("assets/elderhall-candidate")),
    artifactSha256: elderhallArtifactDigest(".vercel/output/static"),
  });
'
```

Run `VERCEL_ENV=production npm run build:web`, then
`npm run verify:web:runtime`, and qualify that exact commit before an
authorized promotion. The production build compares its output with the
accepted runtime digest. Keep a known-good revision 5 artifact available to
roll forward if the release fails. If service must fall back to revision 2,
tell players with revision 5 saves to export the exact record from the title
screen and retain it until revision 5 returns. Leave browser storage intact.
The older build can restore service for compatible saves while revision 5
progress remains available for recovery in a compatible build. If a revision
2 write archived the revision 5 record, the restored revision 5 title offers
**Export archived save**. Export it and use **Import** from the Lantern menu
to resume it. The active run remains selected until the player imports.

Preserve the current production revision 2 artifact for rollback. It can
write an active revision 2 save while a distinct revision 5 archive and
backup remain in their original slots. An older revision 2 build can pause
an update when it cannot safely rotate a backup. In that case, export any
unsaved progress from Lantern before closing and reopening the game.

Run the same-origin transition check with the historical revision 2 artifact
for the initial upgrade, the current revision 2 build for rollback, and the
probe-free revision 5 build for upgrade and recovery.

```sh
RELIQUARY_LEGACY_STATIC_ROOT=/path/to/revision-2/.vercel/output/static \
  RELIQUARY_ROLLBACK_STATIC_ROOT=/path/to/current-revision-2/.vercel/output/static \
  RELIQUARY_QA_CHANNEL=chrome node tests/browser/elderhall-release-transition.mjs
```

## Revision 5 release record

The repository owner confirmed mobile testing and directed the merge on
November 28, 2026, and authorized a mobile-web or emulator playthrough as the
substitute for unavailable handset access. The handset test is owner-reported.

Delegated visual acceptance covers the six original Elderhall landmarks, the
Quiet Lantern inn, the terrain and well paving, and the shipped portraits for
candidate `6cd1ac10ab9f0e1384c28f0f11872d0073b34065`. The gate and player
cue were readable at the crossing, along with the well and door thresholds in
the reviewed frames. At 844×390 the HUD covers the gate early on approach and
the gate becomes visible closer to the arch. The candidate uses the original
replacement landmarks and the portrait and inn sources listed in the
[art provenance record](ASSET_PROVENANCE.md).

All four local digests matched [candidate CI evidence][r5-ci]. The production
build passed runtime isolation. A 390×844 mobile Chromium context with touch
enabled resumed a save offline, visited Maren and Binding Grove, saved again,
reloaded at the same tile and returned to Elderhall. All 25 candidate images
decoded offline.
CI exercised same-origin upgrade, rollback, and recovery. The current
[revision 2 deployment][r2-deployment] is the rollback point.

[r5-ci]: https://github.com/gthgomez/reliquary/actions/runs/46127360813
[r2-deployment]: https://vercel.com/jonathan-gomez-aguilars-projects/reliquary/MVLozq4A4PnNbJM6LqS9FAwBdrw3

### Progressive loading release record

The performance campaign retains the approved revision 5 map and original
candidate environment and portrait bytes. The three world, environment
manifest, and portrait digests match the November 28 approval exactly. The
derived title and encounter backgrounds were reviewed in browser-sized
portrait and desktop comparisons. The recipe preserves the original JPEGs and
does not change creature, portrait, terrain or collision assets.

The renewed artifact approval is bound to implementation commit
`22edb6abdc4d15fc06916e0d8a2ee680e759937d` and to the exact probe-free
artifact digest
`e66fa89069eefd06ca7a701e05b1f0a05ad64a9f0408afbedd3823f317775fcd`.
This qualification uses mobile Chromium emulation under the delegated release
procedure. The campaign includes production-browser checks, offline save
migration and exact-byte recovery. [Qualification](STARTUP_PERFORMANCE.md)

Stage the production deployment without assigning production domains.
Verify the exact revision and artifact through the production build gate and
wait for Linux and Windows CI before promoting the staged deployment.

### Battle progression release record

The gameplay campaign retains revision 5 and the approved Elderhall manifest,
world geometry and portraits. The sprite atlas and deterministic extraction
for Gutterrat, Gravegnaw, Dewslime, Bogslime and Slime King are recorded in
[Asset provenance](ASSET_PROVENANCE.md).

Delegated visual and technical review covered the creature contact sheet
and the probe-free Chapter One build. Touch-enabled Chromium at 390 × 844
exercised real encounters from an imported v4 save, rewards, Gutterrat level
growth, deferral across reload, the full ceremony, the new Reliquary entry and
a Shadowclaw attack after reload. The offline repeat used reduced motion and
muted sound. The terminal action remained reachable at eight landscape and
portrait sizes and at 200% root text on a 320 × 568 viewport. This evidence is
from browser emulation. [Progression and recovery rules](GAMEPLAY_PROGRESSION.md)

The reviewed implementation commit is
`e1a6c9d254190ff0f77c54f0e82d42a21ee339d7`. Its probe-free runtime artifact
SHA-256 is
`d35d1a776f1903f54b65896b130a243b93fbf77bf78afef0514fcb9e2ea1ef15`.
The offline pack contains 149 files and 5,440,973 bytes. The preceding
revision 5 rollback deployment is `dpl_2KW2vLPourVngxsu9CqZVyce3JNx`
at commit `953cf60a90b51298c703f234e2f69df82dab5d92` and uses save v4.

Exact-head PR and cumulative main CI remain release gates. Qualify the
staged artifact against the pinned digest before assigning the public alias.

### Hollowmere integrated release record

On November 30, 2026, the owner explicitly accepted the corrected Bramble
artwork, the consolidated Hollowmere campaign and its offline recovery repair.
The approval names source commit
`bde8fb63fcd53ff23928298c16621237727e9bbc` and the probe-free artifact SHA-256
`36dd6884e906811bba9498a3705931c9872ee6bdaf4df3cd0dc13fcb6d0ecce3`.
It covers PR #72 and PRs #74 through #82 through their verified ancestry.
The Elderhall manifest, world and portrait digests retain their approved values.

All five jobs passed at the reviewed head. Ubuntu and Windows independently
generated the approved digest. Browser qualification included repaired cold
startup, save versions 5 through 8, byte-exact rollback export, guarded worker
updates, battle progression, the Lantern and Creature Codex, and Bramble.
The original handset warning and uncontrolled intermittent worker delay remain
open. The review did not exercise a physical Galaxy S25 Ultra or the owner's
Windows machine.

The preceding production deployment and rollback target is
`dpl_A8EPmq9ew3C69NDHXkGG2YDgycPt` at
`5c895f0ce1ad77fd688bca90f7895be3125c1eb9`. Retain exact export and
roll-forward recovery for saves written by the newer release.

[Exact qualification CI](https://github.com/gthgomez/reliquary/actions/runs/46360390530)
· [Qualification evidence](https://drive.google.com/file/d/14F6CZESNyP3dE6d8HR5Y8VOpSZNKqj_U/view)

## Art of the Pact release approval

On December 4, 2026, the owner approved candidate
`161032e857b4a9294291b149e89898f70d49151b` and runtime SHA-256
`a0e23e4dc235c9932ea29991aaca5df3c36808b730929918d7f80a74db67e10c`
for the release record. All five [candidate CI jobs](https://github.com/gthgomez/reliquary/actions/runs/47406067584) passed.
Public promotion follows the staged release procedure above.
