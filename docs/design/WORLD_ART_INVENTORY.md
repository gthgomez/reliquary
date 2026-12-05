# World art inventory and qualification

Generate the current inventory from the same registry and asset collector as
the game. Node 24 runs this against source, including the selected Elderhall
world revision, without browser controls or private media.

```bash
mkdir -p qa-evidence/world-art
node scripts/inventory-world-art.mjs > qa-evidence/world-art/inventory.json
```

The report lists every registered map, its dimensions, terrain symbols, props
and building instances with world and render footprints, decoration placement
and layering, NPC sprites and portraits, travel targets and battle backdrop.
It also lists registered image URLs and keys including all 16 player walk
frames, every creature sprite, NPC atlas clips and battle animation families.
The public source-file listing also exposes masters and fallback artwork
outside the active loader. Production image membership comes from the served
artifact and its offline manifest.

## Rendering and asset sources

| Surface | Source and behavior |
| --- | --- |
| Registered maps | [Registry](../../src/game/maps/registry.ts) and its imported regional definitions. The [reference index](VISUAL_REFERENCE_INDEX.md#registered-locations) identifies the complete set at intake. The [tile contract](../../src/game/world/tiles.ts) maps ground symbols to materials, blocked cells and encounter terrain. The [interaction registry](../../src/game/world/interactions.ts) covers object-driven exits in addition to ground warps. |
| Base materials | [Terrain bake](../../src/game/world/terrain.ts) resolves grass, dirt, cobble, water, marsh, wood, cave floor and wall, plus Mirefen's marked plank crossing. Base and variant tiles are in [public/game/tiles](../../public/game/tiles). [Atlas selection](../../src/game/render/terrain-atlas.ts) defines each regional row and [path composition](../../src/game/render/tile-surface.ts) clips soft joins. |
| Scene ground | The [Elderhall revision 5 pack](../ELDERHALL_CANDIDATE.md) supplies grass, dirt, stone and authored landmarks with metadata. The engine also paints [room materials](../../src/game/render/room-visual.ts) and uses [Rowan's room painting](../../public/game/rooms/rowan-cottage.png). Existing ground details include the Grove ritual stones, Elderhall wear and verges, Briar Road and Crownpool Living Wilds paintings, Autumn Sanctuary leaves and Ashvale’s runner. |
| Props and overhangs | [Public props](../../public/game/props), the [world art registry](../../src/game/maps/art/index.ts) and the [world actor renderer](../../src/game/render/world-actors.ts). Ground detail bakes beneath actors. Rooted props and canopies sort by the y-position of ground contact and share a local fade to reveal the player. Geometry stays with the existing object and its interactions. |
| Characters and creatures | [Asset collector](../../src/game/assets.ts) and [portrait resolver](../../src/game/portraits.ts). The player has four directions with four frames apiece. Every species shares its registered sprite across the surfaces that resolve that asset. NPC role art, the original Bramble atlas, expression portraits, Sela and Elderhall-specific portraits resolve through the same scene loader. |
| Camera and animations | [World transform](../../src/game/render/world-transform.ts) and [safe framing](../../src/game/render/world-camera-safe.ts) keep ground and actor positions aligned. [NPC animation](../../src/game/world/npc-animation-registry.ts) records Bramble’s dialogue, dance, gestures and locomotion. Creature idle, attacks, binds and other combat cues use [battle motion](../../src/game/render/battle-creature-anim.ts) and the [technique registry](../../src/game/render/technique-animation-profiles.ts). |
| Environmental light and motion | [World time](../../src/game/world/world-time.ts) drives Elderhall, Briar Road and Meridian Well’s ambient night presentation. [Night canvas art](../../src/game/render/elderhall-revisited-art.ts) supplies Elderhall building lights, lanterns and motes. Tallow joins Elderhall after dark through [a scene variant](../../src/game/world/elderhall-revisited.ts). [Water glints](../../src/game/render/world-water.ts) use the existing water tiles in authored wetland scenes. |
| Title, battle and interface | [Background sources](../../public/game/bg) supply the title, five terrain backdrops and one Briar Road arena. [Battle framing](../../src/game/render/battle-scene.ts) places creatures, platforms and effects. [Dialogue scenes](../../src/game/ui/DialogScene.tsx) and the [Lantern art](../../src/game/ui/LanternArt.tsx) use their registered illustrations and interface artwork. |
| Loading and offline | [Asset scheduling](../../src/game/asset-scheduler.ts) prioritizes entry scenery and actors. [Image integrity](../../scripts/game-image-integrity.mjs) binds packaged bytes. [PWA build](../../scripts/build-pwa.mjs) and [offline worker](../../scripts/reliquary-offline-worker.js) control offline coverage. |

## Baseline diagnosis

Matched landscape fixtures on main `28d4558` showed different strengths
across the 26 maps. Briar Road’s dirt painting follows a bend and Crownpool’s
shallow rim makes the shoreline readable. Elderhall’s gate, lantern and well
already have strong identities. Binding Grove’s ritual furnishings sit above
broad repeated grass, and the straight Wildwood trail takes little direction
from its separated trees. Briar Camp and the cellar show rows of identical
encounter grass. The shops and inns share sparse, closely related furnishing
layouts. Ruin interiors have different gameplay uses yet repeat tiled wall
faces, scattered fixtures and rectangular pool silhouettes.

The references use scale, contrast and clustered detail to establish a
destination and a quiet way to reach it. Carry that hierarchy into the scene
through larger landmarks, organic edges and soft shifts across a material.
Use houses, furniture, rooted plants and utility fittings to distinguish
settlement, habitat and archaeological space on the existing footprints.

## Browser qualification

- Build a local game for visual review with `node scripts/build-web.mjs --candidate`.
  Keep the exact production digest gate intact. Record the commit, build
  digest and browser version for the shots. Use the local static root
  `.vercel/output/static`.
- Reuse [the visual audit](../../scripts/visual-audit-headless.mjs),
  [visual clarity evidence](../../scripts/visual-clarity-evidence.mjs) and
  [browser journey helpers](../../tests/browser/helpers.mjs). Select
  `RELIQUARY_QA_CHROMIUM` for an installed Chromium in suites that use
  `launchQaChrome`. [Startup performance](../STARTUP_PERFORMANCE.md)
  documents the existing timing harness.
- Capture equivalent cameras in portrait, landscape and desktop, using
  fixed map IDs, positions, times and progress flags. Run
  [the matched world capture](../../tests/browser/world-art-evidence.mjs)
  separately against each static build using `RELIQUARY_STATIC_ROOT`,
  `RELIQUARY_WORLD_REVISION` and `RELIQUARY_WORLD_EVIDENCE` to identify the
  build, revision and screenshot directory. Capture exploration and
  interactions with browser input. Check collision, path legibility,
  encounters, transitions, save restoration, offline startup and failure
  recovery. Record an independent assessment of the playable candidate to
  guide repairs.
- Keep captures and reports in ignored `qa-evidence/` or `artifacts/`.
  Include only game pixels in shared comparisons. Use the A-numbers for
  the private atlas linkage.
