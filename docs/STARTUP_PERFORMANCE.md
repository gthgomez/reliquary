# Progressive loading qualification

The baseline was the verified revision 5 production build at
`49337e8732c185ffdefdf121cdbfc68d5cb68331`. The public alias served
`dpl_HXdCFHjp3sD8fCPKa4mFZJQnxfno`. PR #70 had passed review CI. The subsequent
main-branch run failed the Windows Enter-focus journey after production was
already serving that commit.

- [Revision 5 promotion](https://github.com/gthgomez/reliquary/pull/70)
- [Baseline main-branch CI](https://github.com/gthgomez/reliquary/actions/runs/46182085313)
- [Baseline production deployment](https://vercel.com/jonathan-gomez-aguilars-projects/reliquary/HXdCFHjp3sD8fCPKa4mFZJQnxfno)

## Startup and offline behavior

The old loader requested 121 catalogue entries in one burst and made 71 images
essential to entering the world. Any pending
essential image kept Start and Continue disabled. The 15-second warning reported
the stall while the request remained open. In Chromium, holding `/game/props/boulder.png` reproduced the warning at
15.75 seconds and 99% progress. Start remained disabled, the request was still
pending, and the game had written no save. The cottage does not use this image.
The resource that stalled on the owner's device remains unknown.
The old loader also handed the game JSON manifest to the image pipeline, made
battle art compete with the opening scene, and cleared the terrain bake when
unrelated images finished. The service worker started its complete precache at
page mount.

The new inventory assigns stable keys and build-generated SHA-256 identities to
images. The renderer and dependency planner share the map terrain bake, placed
objects, NPC portrait resolution, and world map. Start prepares the cottage.
Continue reads the validated and migrated save without writing to storage and
prepares its scene and companions. The New Game replacement confirmation
prepares the cottage only when requested.

The scheduler shares requests by URL, decodes verified bytes before entering a
scene, and runs up to five requests at once. At most two active slots serve
speculative work. Its nearby queue follows map warps and visible doors, ranked
by distance and filtered by story gates. Encounter preparation follows regional
tables, fixed encounters and the active party. Combat waits for the actual
opponents, backdrop, party and reachable evolution forms. A transition retains
the current scene until required art is ready. Players may cancel ordinary
transitions. The terrain bake changes when its map changes.

Interactive loads allow one automatic retry after recoverable failures.
Timeouts abort the request after eight seconds. A stalled transfer, an HTTP
failure, invalid bytes and decode failures have different diagnostics.
Successful resources survive retries. Distant images and catalogue illustrations
are deferred to nearby preparation, gameplay use, or offline installation.

The first full offline installation starts after ordinary play begins, or
immediately when the player chooses **Download for offline play**. Workbox only
activates once it has the complete Chapter One pack. During the first install,
already verified scene images can seed the corresponding cache revision and
avoid a second transfer. Each offline entry uses content integrity. The worker
validates the cached shell and pack before reporting **Available offline**.
Settings, reconnect and app resume recheck the active offline pack so an open
journey can detect cache eviction. Recovery checks the exact cached revision
and re-fetches failed resources with integrity validation. When storage refuses
to cache an otherwise valid network response, the live scene can still use its
artwork while offline availability remains unverified. Cache recovery leaves
save storage untouched. Update reloads wait for consequential interactions to
finish and require a successful save flush when the session needs one.

## Artifact size

| Resource | Baseline bytes | Candidate bytes | Change |
| --- | ---: | ---: | ---: |
| JavaScript | 1,163,747 | 581,102 | −50.1% |
| JavaScript, gzip level 9 | 252,892 | 179,823 | −28.9% |
| CSS | 115,798 | 92,479 | −20.1% |
| CSS, gzip level 9 | 22,302 | 19,376 | −13.1% |
| Complete offline precache | 9,151,815 | 5,343,555 | −41.6% |

The candidate precaches 149 resources. The baseline precached 150. The six
derived WebP backgrounds save 2,643,797 bytes. The unused panel was removed
from the public artifact, and original artwork remains in the source tree.

## Reproduce the browser measurements

Use Node 24 and Playwright Chromium. The harness measures the normal public
build with ordinary game controls.

```sh
npm ci
npx playwright install chromium
npm run build:web
RELIQUARY_PERF_REPEATS=3 RELIQUARY_PERF_OUT=qa-evidence/startup-performance.json npm run perf:startup
```

Set `RELIQUARY_STATIC_ROOT` to compare a preserved production build and
`RELIQUARY_PERF_URL` to measure a deployment. Use `RELIQUARY_PERF_REVISION`
to identify each artifact in the output. The measurement report contains the
network profile, timing checkpoints, request waterfalls, and ordinary input
evidence. The CI mode asserts correctness and dependency boundaries on Linux
and Windows without enforcing a shared-runner timing threshold.

[Artwork size, source digests and visual comparison](ASSET_PROVENANCE.md#compact-runtime-battle-and-title-backgrounds)

## Update qualification

To replay the preceding production revision 5 build on the same origin, set
`RELIQUARY_PREVIOUS_STATIC_ROOT` to its preserved static directory and run:

```sh
RELIQUARY_PREVIOUS_STATIC_ROOT=/path/to/preceding/static node tests/browser/startup-release-update.mjs
```

In a 390 × 844 touch-enabled Chromium context, the local preceding production
worker switched to the new shell in 1.41 seconds. The next offline reload and
Continue reached the saved cottage in 225 milliseconds. The saved map, tile,
gold, inventory and world revision matched the preceding production save.
Those single-run update timings include the controlled local network and
browser input. The separate release-transition check covers revision 2
migration, rollback, byte-exact export and roll-forward.
