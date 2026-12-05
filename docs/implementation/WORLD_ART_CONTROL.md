# Reliquary world art control candidate

The campaign began on main at `28d4558fc6405dcab28a4f54167195adabea40ee`.
`codex/world-art-reconstruction` is the control branch for the comparison
with the future AGES workflow. It uses the existing runtime, Playwright
suite and authoring tools. The release record still identifies the previously
approved production artifact.

## Inputs and implementation

The Project Brain, Visual Bible, and Hollowmere regional design informed the
campaign. The original Drive ZIP contained 22 distinct JPEGs. Each was opened
for visual review, and its archive membership and checksum were checked.
The [reference index](../design/VISUAL_REFERENCE_INDEX.md) preserves the A01–A22
identities, maps them to current locations, gives the authorized retrieval
route, and identifies the checked ZIP. Its local copy is Git-ignored. No
reference image is a recipe input or a candidate-build asset.

Presentation is registered for all 26 playable maps. The existing terrain
bake and depth pass handle the floor paintings, scenery and sprite placement.
The renderer adds water glints within existing blocked water, uses the true
Elderhall window and threshold positions at night, and fits short portrait
maps to their authored height. Reduced motion leaves the water still. The
existing game clock and habitat flags continue to drive the gameplay states.
The legacy Elderhall build keeps its original road and well treatment.

The canonical map registry serializes to the same SHA-256
`148aa97eddb21e8f7bd299528824e5a22265406d1d0b59d5352c74870ec80d2b`
with revision 5 enabled, before and after. The project retained the current
map IDs, route and interaction data, actors, encounters, and save schema.
The [art manifest](../../assets/world-art/manifest.json) pins the assets,
recipes and byte counts.

## Control production record

Agents authored and reviewed in parallel, with one integration owner. The
existing OpenAI Codex GPT-6 workflow authored the Python and TypeScript.
Python with Pillow 13.0.0 rendered deterministic blank-canvas recipes, Node
24 resolved map geometry, and Playwright ran locally installed Chromium.
No ImageGen or other external image-generation service was called. Tool
billing and exact model routing were unavailable. Times are approximate
elapsed windows unless given as a measured command duration. Lanes
overlapped and shared CPU, so their durations cannot be summed.

| Lane | Attempts and manual refinements | Available timing |
| --- | --- | --- |
| Elderhall and Thornkeep | Terrain proof, full ground and scenery, then matched review revisions to clay verge widths, localized gardens, stone chips, tree shade, and the Warden door sill. A20 informed settlement lighting, and A01/A18 informed stone, roofs and structure. | About 9 minutes from references to the revised art. Redraw check 29.13 s wall and 2.17 s user CPU under concurrent captures. |
| Grove, Briar Road, Wildwood, Briar Camp and Autumn Sanctuary | Initial material and silhouette pass, matched review, then smaller leaf clusters, more varied road ruts, a closed tent flap and flat leaf-strewn paving. The oak rises over the Grove's actual ritual stations. A01/A02/A07/A12 guided rooted canopy and ritual framing. | About 15 minutes through revised artwork. |
| Mirefen, Crownpool, Reedcrypt and Meridian | Initial opaque paintings and landmark props, then visual review of shore profiles, reed clustering, flooded pilings, approach sills and the Watch Basin's shadow. A03/A11/A14–A16 informed banks, water depth and silt. | Initial recipe around 16:08–16:14 UTC. Revisions followed the matched 18-frame review. |
| Ashenbarrow, Westroad, the Underway, the Quiet Heart, Cairn Vault and Cellar | First painting and landmark pass, second pass on geology and local light, then targeted ore contrast, cellar wear, gate clearance and occlusion. A01/A10/A13/A16/A21/A22 informed stone edges and relic hierarchy. | Initial pass 16:08–16:15 UTC. Revised full generation 115.019 s under concurrent browser load. Targeted generation 18.569 s. |
| Cottage, service rooms, Warden Hall and Ashvale Manor | Initial room materials and fixtures, then a cooler inherited runner, aligned hall window, restrained cottage daylight and a grounded Calder jar. A17/A21/A22 informed timber, textiles, moonlight and clear ceremonial approaches. | About 6 minutes through initial implementation and draft review. Revised capture followed the first 24 frames. |
| Integration | Frozen main build, first candidate, independent scene review, then regional repairs and a final candidate. Canvas work uses existing paint and culling paths. The production approval gate is left in place. | Build and browser measurements are included with the comparison evidence. |

## Reproduce the evidence

Run the existing test tools with Node 24 and the pinned dependencies.
`node scripts/build-web.mjs --candidate` makes a probe-free playable build.
Serve only `.vercel/output/static` from a local HTTP server for play.

Use `VITE_ELDERHALL_CANDIDATE=1 node tests/browser/world-art-evidence.mjs`
for all registered maps and supplementary approaches. Point
`RELIQUARY_STATIC_ROOT` at the frozen main build first and then at the
control build. Give the runs different `RELIQUARY_WORLD_EVIDENCE` directories.
The report records save positions, world time, screenshots, viewport and
image hashes. Portrait and landscape emulate touch. The same procedure can
be run with a locally installed browser by setting
`RELIQUARY_QA_CHROMIUM` to its executable.

`node tests/browser/world-art-recovery.mjs` tests failure and retry of a
specific reconstructed image, service-worker coverage, and offline Continue.
`RELIQUARY_WORLD_FRAME_PACING=1` in the capture script also records 90
browser frame intervals per scene with motion enabled. Use the scene and
viewport filters to repeat these measurements in a quiet environment.

Browser qualification records Chromium viewport and input emulation.
Physical-device qualification requires access to physical devices.

## Candidate qualification

The control artifact SHA-256 is
`829faa2abe994033939ac20192120621e38af6b7bd4de62376c78d7ecfaf3205`.
It contains 71 original PNGs totaling 967,547 bytes.
The installed precache grew from 177 files and 6,107,019 bytes to 248 files
and 7,090,161 bytes, including all 71 new PNGs.

Ordinary browser input qualified all three starter pacts, the first real
encounter and reload, settlement services and the Warden threshold, the
Briar day/night survey, the Wildwood cave approach, Mirefen binding and
evolution, Crownpool rematches, Reedcrypt sluice and offline retreat,
Westroad and Ashvale story interactions, and the Cairn and Meridian pacts.
The asset recovery test simulates a missing Elderhall ground painting and
checks retry, offline reopening, and the saved position. The browser visual
audit ran across five emulated viewports. Its initial companion inspection
finding came from a stale selector, which was updated to use the current
accessible button. The revised audit reported zero findings.

The idle frame interval median was 16.7 ms across both builds in the six
sampled map/viewport cases. Control p95 values ranged from 16.7 to 16.8 ms.
Main p95 values ranged from 16.8 to 33.4 ms during the paired run. These are
90-interval Chromium samples with motion enabled and a shared host.

The independent image review identified a remaining low-contrast silhouette
when Rowan is partially hidden by the Wildwood oak. The local canopy reveal,
trail traversal, and save and reload under that canopy were exercised.

The final local platform suite completed with 876 passes and six skips.
Type checking, content validation, and source lint passed. Lint excludes
generated evidence and the private reference directory.

The repeated cold Continue tests transferred 1,658,724 bytes on main and
1,788,278–1,792,044 bytes on the control. Both profiles kept the new-game
startup scene free of distant assets. In the same run, mobile-profile
Continue to world was 352 ms on main and 356 ms on the control. Broadband
Continue to world was 173 ms and 495 ms respectively. These are single
profile runs on a shared host. The archive includes the waterfall traces
from both passes, including the runs made during concurrent review.
