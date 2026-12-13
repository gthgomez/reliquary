# Asset provenance manifest

This is a working provenance manifest, not a legal clearance. No attribution or
source-license file was present in the initial repository, and the repository
has one initial commit. Unresolved entries are retained and flagged rather than
deleted.

## Rowan's cottage room

`public/game/rooms/rowan-cottage.png` is original project artwork drawn by
`scripts/draw-rowan-cottage.py` and covered by the repository license. Its
176 × 144 pixels map to the existing 11 × 9 room at 16 art pixels per
32-pixel world tile. The room composition uses existing furniture assets,
whose attribution is recorded elsewhere in this manifest.

## Binding Grove stonework

`public/game/props/grove-ritual.png` is original project artwork drawn by
`scripts/draw-binding-grove.py` and covered by the repository license. The
transparent 160 × 48 PNG is a ground decoration aligned to the existing
starter positions at 16 art pixels per world tile.

## Briar Road and Wildwood terrain

`public/game/tiles/woodland-atlas.png` is original pixel artwork drawn from a
blank canvas by `scripts/draw-woodland-terrain.py` for Reliquary as part of the
owner's product quality campaign and covered by the repository license. The
recipe uses Pillow, fixed seeds, hand-selected colors and authored plant
geometry. It imports no source art, downloaded texture, or image generation.
The art was compared against the in-game town and grove for palette and scale.

The 128 × 192 RGBA sheet has four 32 × 32 variants per row. The rows are
Briar meadow, Wildwood understory, shared dirt, low brambles, ferns, and
roadside stones and leaves. The first three are opaque materials. Undergrowth
and verge rows have transparent backgrounds and align within the existing
walkable tiles. Native encounter regions alone select encounter undergrowth.
The public asset is included in the ordinary offline build and is optional at
runtime, where legacy tile artwork remains the fallback.

- Source SHA-256 `8b370b0cc6415d506423dd465e3dc602851c24a4b1ab7229711d05c53029a8e6`
- Runtime PNG SHA-256 `919c9c9c70bbac2e826a4f312f0cb8365ee9fb834f671937f5c538e8dc61e8aa`

## Hollowmere Westroad listening stone

`assets/living-world/westroad-listening-stone.svg` is the hand-authored vector
master for a new 48 × 48 pixel Westroad waystone. Its three sound arcs echo the
ordered marks in the Hushed Gallery. The design uses the existing slate,
lichen and tarnished brass palette and no external image, font, or linked
resource. CairoSVG 2.9.1 rasterizes it with
`python scripts/render-westroad-listening-stone.py` into
`public/game/props/westroad-listening-stone.png`. The ordinary prop inventory,
renderer and offline manifest load that 48 × 48 PNG without a runtime URL
override.

- SVG master SHA-256 `e5179b2e419bbe2253854de76ac1ae0cd92da9abb84723a21e796d914e126d4e`
- Runtime PNG SHA-256 `04ed78d347c7eb51cdade5731efebdea6c299dff79a8a6975aab810642ce247b`

## Regional route terrain

`public/game/tiles/chapter-route-atlas.png` is original project artwork from
`scripts/draw-chapter-route-terrain.py` and is covered by the repository license.
The fixed-seed Pillow recipe defines its pigments and forms without source images.
The 128 × 512 RGBA atlas has four 32 × 32 variants per row, with matched edges
within each material. Thornkeep uses worn lawns, earth and dressed cobbles.
Ashenbarrow uses low-relief slate and dark basalt faces. Mirefen uses damp moss,
rooted reeds, water, clay and a plank bridge. Westroad uses fern-green grass and
limestone. The Quiet Heart uses cool slate, Autumn Sanctuary uses rust leaf litter
and a pale trail, and Ashvale Manor uses muted plum and walnut boards. The renderer
selects these precached materials from the existing map symbols, with legacy tile
fallbacks.

- Runtime PNG SHA-256 `5a2b51154755a65b28065a3efc8458aea45eda3cc1ad92fc93c703f0c9c30ca0`

## Hollowmere's Living Wilds ground art

Crownpool and Briar Road use original ground paintings drawn from blank
canvases by [the Living Wilds recipe](../scripts/draw-living-wilds-ground.py).
The recipe uses the game's ground symbols and encounter rules for placement.
Its shapes and pigments are authored from coordinates and a fixed seed.
The private Visual Bible references informed wetland palette, worn trail and
layering direction. No reference image was opened by the recipe or incorporated
in the output. The project license governs the runtime artwork.

| Runtime PNG in `public/game/props/` | Pixels | Bytes | SHA-256 |
|---|---|---:|---|
| `living-wilds-crownpool.png` | 320 × 288 | 19,569 | `643c0a95d1aded7a786c3727c282547712e11e3550d96344a1a78b37f9246756` |
| `living-wilds-briar-road.png` | 320 × 448 | 27,154 | `9c227daedf1c76568195c762774e272543b015290daf27eea672fd93162723b4` |

Both paintings use 16 native art pixels per map tile. The existing terrain
bake places them under props, actors and canopy. Crownpool's shallow shore
tracks the original unwalkable water, while sedge conveys the live encounter
areas. Briar Road's worn ruts, seep and roots use the existing walkable
shoulders. The decoration registry loads each painting with its scene and
includes both in the offline package.

Run `python scripts/draw-living-wilds-ground.py --check` with Pillow 13.0.0 and
Node.js 24 for a reproducible redraw. Source SHA-256
`fa7b3025c3641ee06f0201e7cbd2b3cb01645d3627965ca85336f2f642633b8b`.

## Cinematic dialogue synthesis (issue #31, November 2026)

Seven standalone SVGs in `public/game/portraits/` share the game's moss, copper,
parchment and ink palette. They contain no external resources or embedded scripts.

| Files | Source and integration edits |
|---|---|
| `maren.svg`, `cael.svg` | Original hand-authored vector artwork from experiment A, PR #27, commit `7b4f428c0c6f540df659f975ccdd9f63181594ab`; retained geometry and colors. |
| `guard.svg`, `traveler.svg`, `innkeep.svg`, `shopkeep.svg` | Original hand-authored vectors from experiment B, PR #26, commit `27ebd76d5d08d6ca9b6facd787f6f6a954f7c489`. Removed rectangular backgrounds/vignettes for the shared scene; connected collars/necks and adjusted guard/chandler head placement for large presentation. Generic role art, deliberately shared by same-role supporting NPCs. |
| `patch.svg` | New original SVG geometry for this integration: goblin ears, green skin, patched cloak and coin clasp. Builds on C's goblin-specific identity/directional art idea (PR #29, `a8fdfa77ee7047c30054ae71981a0deebdfee601`), with B's restrained supporting-character palette; no C SVG framework copied. |

DOCUMENTED: source PRs describe their SVGs as original in-repository agent-authored
markup, without external art or image-generation services. OBSERVED: this
integration reuses the committed SVG source above and authors Patch directly;
it introduces no downloaded or franchise art. Experiment attribution per issue
#31: A = DeepSeek Flash 4.1, B = GLM Flash 5.3, C = Ling 3.1 Flash (the latter
corrects PR #29's body attribution; it does not affect runtime behavior).

All seven files are included by the existing PWA public-asset precache. The
canvas preload inventory and existing source-art provenance remain unchanged.

## Elderhall revision 5 portraits

`scripts/draw-elderhall-portraits.py` contains the original hand-placed pixel
drawings for Maren, Cael, the gate guard, the traveler, both inn and shop
keepers, and Patch. The drawings use the established Reliquary character
identities and transparent 80 × 104 native raster artwork. Pillow writes
the PNGs directly at that scale. The source script and per-image SHA-256
hashes, dimensions, and visible bounds are recorded in
`assets/elderhall-portraits/manifest.json`. Candidate builds place the assets in
`/game/elderhall/portraits/` and precache every image. The repository owner's
delegated original-art authorization is recorded in the manifest.

The new Quiet Lantern inn was generated from an original text brief using
OpenAI ImageGen. The source SHA-256 is recorded in the inn's environment-pack
entry. `scripts/prepare-elderhall-inn.mjs` validates that source, crops its
alpha bounds, and nearest-samples two bands to give the doorway more room
at gameplay scale. The runtime PNG is 160 × 156 with a ground anchor of
(92, 152) and a render size of 3 × 2.925 tiles. The generated master stays
outside the public repository. The environment manifest binds the packaged
PNG hash to those placement values.

## Elderhall revision 5 landmark replacements

The cottage, guild hall, shop, roofed well, tree and gate in environment pack
0.4.0 were drawn from blank canvases in
[`scripts/draw-elderhall-landmarks.py`](../scripts/draw-elderhall-landmarks.py).
The owner commissioned these original replacements for Reliquary. The drawing
used the written direction (warm earth, slate, copper and foliage, upper-left
light) and the game's existing placement geometry. It did not use the earlier
landmark images, the source reference, the review concept, or third-party art.
The source and PNG digests are in the environment manifest. The project LICENSE
governs distribution of the package; the provenance record makes no exclusive
copyright determination.

The previous six assets were conditioned on a reported source reference with
SHA-256 `04ac8efeb1b52dd63f026c222dceb4427ab2514f54741561813ddbfb90f967c5`.
The review concept was recorded as
`728e564e61be46bc75ebc41481af637b27f104575d5e87458423f47ab782a4ca`.
Targeted searches of project evidence, authorized archives and AGES found
neither image or a source-rights record. The two identities remain distinct and
unresolved in historical evidence. Neither is a source for the current pack.

## Compact runtime battle and title backgrounds

`scripts/derive-runtime-backgrounds.py` derives the six browser runtime
backgrounds in `public/game/bg/*.webp` from the repository's corresponding
1792 × 1008 RGB JPEGs. Pillow 13.0.0 with libwebp 1.6.0 uses quality 85 and
method 6; the script preserves the JPEG masters and dimensions. These
pixel-art scenes are shown full-screen and were reviewed side by side at
390 × 844, 1280 × 720, and 1440 × 900 CSS-pixel cover sizes. Mean grayscale
absolute error after browser-sized resampling stayed below 1.04/255 at the
phone size, 2.03/255 at 720p, and 2.24/255 at desktop size. The WebP variants
retain the same composition and visible detail at game display sizes.

| Background | Source JPEG SHA-256 | Runtime WebP SHA-256 | JPEG bytes | WebP bytes |
|---|---|---|---:|---:|
| `bg_cave` | `3aec2ae8bbb0cdd5f7a356e6ae7ed186d101da4edbbb2d62815a92d32ccc883e` | `3083268200c973c37b273f4f758e8241f9e8ae7f403475df749ff596f1b0ac12` | 727,669 | 309,340 |
| `bg_forest` | `68b10f8b4c10b79226fa0caf3a1abf3a584136aa73817e6990dbbe81afb31ab2` | `166353b3ca94fd81b2b68d1ab8ec6f60a297a87eff0e9df6dc9c3369fc868721` | 860,362 | 374,414 |
| `bg_grass` | `20a1efb83bdfdb62d8f53e1dd1de5ae52a4b38d1a4f45489524d268c33bb8594` | `6ea41b67a74aa17b4c87844592016749128d36a2c7e944facb3a5ef32f00f70d` | 865,203 | 372,506 |
| `bg_keep` | `4f979bca85269f4b0ab5df3f1d3f9a55d6adceea0ab66638fc3f07b18830f214` | `e8b89ec4df8763f79f7b51883e0fc05d3beb17f2f84adf6c77a79d8f06903aad` | 615,698 | 214,266 |
| `bg_marsh` | `6718dd70d88b706c6f8c160d2b44795921e6bdcb842745436fb68674a67b0e80` | `8aef60b692b762d04ac21306f2ddd156f2de86358ec763b1970b522c0573e377` | 614,063 | 224,080 |
| `title` | `832e7eefc505f96347f27e14ddfcedd100eddb4baa3c5106d4a9a20ac1c2cfb7` | `53f92da32da8a73cbe656947d3ba21e8a3f262616354b428bc03defcad3708c0` | 806,472 | 351,064 |

The six runtime files total 1,845,670 bytes versus 4,489,467 source-JPEG bytes
(58.9% smaller). At gzip level 9, the totals are 1,846,353 and 4,417,576 bytes
(58.2% smaller), respectively. The original JPEGs remain in the repository as
inputs to the deterministic derivation script. Production deploys use the
WebP files; the JPEG masters are not part of the runtime public artifact.

`public/game/ui/panel.png` is an unused 1203 × 662 legacy asset. The old loader
preloaded it even though the renderer and UI had no consumer. The production
build omits the panel and the repository retains the source for provenance.

## Reliquary release creatures (November 2026)

`public/game/sprites/gutterrat.png`, `gravegnaw.png`, `dewslime.png`,
`bogslime.png`, and `slime_king.png` are original project artwork generated
from the pinned transparent atlas at
`assets/sprites/reliquary-creatures/source-atlas.png` and prepared by the
deterministic Pillow recipe in
[`scripts/generate-reliquary-creature-art.py`](../scripts/generate-reliquary-creature-art.py).
The atlas brief specifies independent rodent anatomy, reinforced grave armor,
small dew droplet, broad moss heap, and tiered crowned monarch silhouettes.
The recipe uses no random state and is covered by the repository license. The checked record at
`assets/sprites/reliquary-creatures/manifest.json` binds each runtime PNG to
its SHA-256, dimensions, source-atlas SHA-256, generator version, generation
number, and the `Original-ImageGen-Art` rights declaration.

Run `npm run verify:creature-art` to validate the committed hashes and render
each sprite again byte-for-byte. Runtime writes are atomic and the checker
fails on missing, drifted, or nondeterministic output; the ordinary legacy
sprite processors do not include these five IDs, so a recook cannot silently
replace them.

## Exalted creatures and affinity crests

Cairnmaw and Vesperion were generated for the Elemental Affinities and Ascension
campaign. The 1774 × 887 ImageGen atlas used an original written brief as its
sole input. Cairnmaw uses a stacked obsidian carapace, fossil ivory, and copper
fractures. Vesperion uses a four-armed nocturnal silhouette, an indigo mantle,
and an open gold star. The private visual atlas informed palette and readability
guidance.

The original generation artifact is retained in the campaign workspace.
[`prepare-exalted-creatures.py`](../scripts/prepare-exalted-creatures.py) verifies
its SHA-256 before cropping the cells, stripping residual transparent matte,
reducing the palettes, and exporting to the existing 256 × 256 RGBA format.
Both sprites are drawn on a common baseline for the renderer's existing feet
alignment and ground shadows. The nearest-neighbor export preserves the 128-pixel
source grid.

[`draw-affinity-crests.py`](../scripts/draw-affinity-crests.py) draws 18 original
symbols from hand-placed pixel grids. Each 12 × 12 cell pairs a distinct shape
with its own palette and is intended for use beside the readable affinity name.
[`draw-exalted-landmarks.py`](../scripts/draw-exalted-landmarks.py) draws the
ash-stone hearth of Cairn Vault and the tidal mirror of Meridian Well on blank
48 × 48 canvases. Their 96 × 96 exports retain the native pixel grid. Each
silhouette is weighted toward the bottom for its three-tile-wide placement
and remains identifiable at 32 pixels.

The five PNGs add 52,434 bytes to the offline public asset pack before
protocol compression.

The [artwork manifest](../assets/sprites/reliquary-exalted/manifest.json) records
source and runtime hashes, bounds, sizes, and the crest order. The ordinary
Node integrity check verifies the runtime hashes and RGBA dimensions. The
repository license applies to distribution of the runtime assets.

## Legacy art inventory

| Path/category | Likely source | Transformation | Status/confidence | Action |
|---|---|---|---|---|
| `assets/sprites/**/raw-sheet*.png` (smaller intermediates still in tree: 5 `raw-sheet-clean.png` under 1 MB plus `assets/sprites/panel/raw-sheet.png`; the 23 full-resolution sheets over 1 MB were removed, see below) | Original-looking source sheets; AI/Grok involvement cannot be established | Source inputs for sprite processing scripts | Unclear / low | Record generator/source and retain proof of rights |
| `assets/sprites/**/pipeline-meta.json` | Local processing record | Describes crop, component selection, sizing, and frame extraction | Observed / high for transformation, low for source | Keep with corresponding assets |
| `assets/sprites/**/sheet-transparent.png`, `single-1.png`, `animation.gif` | Derived from the raw sheets | `process-game-assets.py`, `fast-process-assets.py`, and recook scripts | Derived / high | Keep pipeline inputs and outputs paired |
| `assets/tiles/**-64*.png` | Original-looking tile source/processed pairs | 64px and 2x2 processed tile outputs | Unclear / low | Verify author or generation source before commercial release |
| `assets/tiles/**-raw.png` | Original-looking tile source masters | Unmodified re-encodes of the Imagine source art | Unclear / low | **Removed from the public repository** — masters retained in private storage |
| `public/game/bg`, `props`, `sprites`, `tiles` | Production copies/derivatives of game art | Browser-ready asset processing/export | Derived / medium | Confirm each source mapping and avoid shipping unused raw sheets |
| `public/og.jpg`, `public/x-banner.jpg`, `public/favicon.svg` | Repository branding assets | Static web deployment assets | Unclear / low | Confirm ownership or replace with cleared assets |

The metadata's `prompt` and `role` fields are empty in the initial commit, so it
does not establish whether an asset is human-authored, AI-generated, generated
by Grok, or derived from a supplied third-party source. This uncertainty is a
pre-commercialization clearance item, not a reason to remove valuable game art.

## Raw masters removed from the public repository

The repository is proprietary licensed. Full-resolution raw masters were being
served publicly from this repository, which undermined both the license and this
manifest. The following paths were removed from the working tree and purged from
git history (29,042,910 bytes total):

- `assets/tiles/{cobble,dirt,grass,marsh,water}-raw.png` — 13,394,644 bytes.
  Unreferenced source masters. The game loads only the 32px tiles from
  `public/game/tiles/*.png` (`src/game/engine.ts`), which are unaffected.
  **Masters now live in private storage** and are regenerated by
  `scripts/process-game-assets.py` from the private Imagine source art.
- `public/game/bg/{bg_cave,bg_forest,bg_grass,bg_keep,bg_marsh,title}.png` —
  15,648,266 bytes. Redundant PNG intermediates emitted alongside the shipped
  JPEGs by `scripts/process-game-assets.py`. The game loads only the `.jpg`
  variants (`src/game/engine.ts`, `src/game/ui/Overlays.tsx`), so these were
  never fetched at runtime.

No image was recompressed or re-encoded in this change; every removed file was
provably unreferenced by runtime, build, and test code, and each had a
smaller shipped derivative already committed.

## Raw sprite masters removed from the public repository

A second pass removed the remaining 26 files over 1 MB (37,997,188 bytes total)
from the working tree and purged them from git history on `main`, on the
`codex/reliquary-hardening` branch, and on the `v0.1.0` tag:

- `assets/sprites/**/raw-sheet*.png` (23 files, 32,735,851 bytes) — the
  full-resolution Imagine source sheets that `scripts/process-game-assets.py`
  writes into `assets/sprites/<name>/` and then feeds to
  `generate2dsprite.py process`. They are pipeline intermediates, not runtime
  assets. `scripts/recook-sprites.py` reads `assets/sprites/beasts/raw-sheet.png`
  for its own re-slice, so the generator scripts depend on these paths; the true
  masters are the `.jpg` files in the external `artifacts/imagine_images`
  directory, which are not in this repository.
- `assets/tiles/{cave,wall,wood}-raw.png` (5,261,337 bytes) — the last three
  `*-raw.png` tile masters. `make_tile()` in `scripts/process-game-assets.py`
  resizes from the external source art, never from `TILES/<key>-raw.png`, so
  nothing reads these files.

Evidence that removal is safe: the engine preloads 78 paths, all rooted at
`/game/` (`src/game/engine.ts:1522-1581`, plus `src/game/ui/Overlays.tsx`),
which map to `public/game/{tiles,sprites,props,bg,ui}`. A search of `src/`,
`server/`, and `migrations/` finds no reference to `assets` at all, and the Vite
build uses the default `publicDir`, so `assets/` is never served or bundled. All
78 runtime paths were confirmed present in the working tree before and after
the deletion. No image was recompressed or re-encoded; each removed file had a
smaller shipped derivative already committed under `public/game/`.

Masters for these files should be retained in private storage, outside this
public repository. This could not be verified from the repository itself, and
the earlier "masters now live in private storage" note in the previous section
should be read as a requirement rather than a confirmed fact.

### Known incomplete: `refs/pull/1/head`

The purge is not yet complete. The blobs remain reachable through
`refs/pull/1/head` (PR #1, closed unmerged), which GitHub rejects writes to
("deny updating a hidden ref"). All 37 blobs removed across the first two
passes — 26 here plus the 11 removed earlier — were confirmed still fetchable
from that ref. Clearing it requires a GitHub Support request; until then these
art files remain publicly downloadable and the history rewrite should be
treated as partial.

## Game art source and runtime inventory

The inventory below records repository sources and browser runtime outputs.
Vite copies `public/`, then `scripts/build-web.mjs` removes superseded JPEG
background sources and the unused panel before publishing. The source tree
contains 8 tile pairs, 16 player frames, 21 species sprites, 6 NPCs, 20 props,
5 WebP battle backgrounds, and 1 WebP title background. The 21 species ids in
`SPECIES` (`src/game/content.ts`) each have a shipped
`public/game/sprites/<id>.png`.

| Repository source or runtime path | Count | Origin per pipeline scripts | Runtime status / provenance |
|---|---|---|---|
| `public/game/tiles/*.png` (`<key>.png` + `<key>-2x2.png`, 8 keys) | 16 | Generated by `make_tile()` in `scripts/process-game-assets.py` from external Imagine source art | Derived from unclear source / low |
| `public/game/sprites/<species>.png` | 21 | Generated from external Imagine source sheets | Derived from unclear source / low |
| `public/game/sprites/player/<dir><0-3>.png` | 16 | Generated from `assets/sprites/player/` sheets (itself unclear source) | Derived from unclear source / low |
| `public/game/sprites/npc/<name>.png` | 6 | Generated from external Imagine source art | Derived from unclear source / low |
| `public/game/props/*.png` | 20 | Generated from external Imagine source art | Derived from unclear source / low |
| `public/game/bg/*.webp` (5 battle backgrounds + title) | 6 | Derived from JPEGs by `scripts/derive-runtime-backgrounds.py` | Runtime output; source rights remain unclear / low |
| `public/game/bg/*.jpg` (matching source JPEGs) | 6 | Generated from external Imagine source art | Repository source only; excluded from production runtime |
| `public/game/ui/panel.png` | 1 | Generated by `scripts/fast-process-assets.py` (`trim_alpha(panel)` from external Imagine source `a7ba3d04-…jpg`) | Unused legacy source; excluded from production runtime; provenance unclear / low |
| `public/game/manifest.json` | 1 | Hand-maintained content manifest (names/ids only, no artwork) | Original repository content / high |
| `public/favicon.svg`, `og.jpg`, `x-banner.jpg` | 3 | Repository branding assets; generating script not identified in tree | Unclear / low |
| `public/__grok/**` (platform/PWA scaffold, not loaded by the game) | 8 | Third-party platform scaffold committed during initial import | Unclear / low — not part of the game's runtime preload set |

**Missing provenance / action items (unchanged rights status, nothing here is
cleared):**

- `public/game/sprites/player.png` ships in `public/game/sprites/` but is
  referenced by no runtime, build, or test code found in `src/` (the engine
  loads `player/<dir><n>.png` frames). It is unused, has no identified
  generating script, and is a candidate for removal or documented clearance.
- The two "Generated from external Imagine source art" categories above depend
  on `artifacts/imagine_images` masters that are not in this repository; their
  license and authorship are unresolved and must be decided by the owner
  (replace, relicense, or retain with recorded proof of rights) before any
  commercial release.

## Hollowmere Ascendant candidate

The Elderhall watch lamp, hand-lantern detail, window and doorstep light masks, and field motes are original canvas artwork in `src/game/render/elderhall-revisited-art.ts`. The windows and doorstep masks align to existing approved Elderhall building sprites. Tallow uses the existing traveler silhouette with an original hand-lantern detail. Moonlit companions recolor existing original creature sprites at render time. The alternate palette carries no inherent attribute modifier. The private 22-image reference atlas informed color and light direction. No reference imagery appears in the game pack.

## Reedcrypt landmarks

The grate, bypass wheel, watch basin and inscription stone are original project artwork. Their 48 × 48 PNGs in `public/game/props/reedcrypt-*.png` total 2,531 bytes and can be regenerated with `python scripts/draw-reedcrypt-props.py` using Pillow. The generator draws directly from its geometry and palette. The two rooms use the existing original `chapter-route-atlas.png` textures for stone, water and marsh.

## Sela of Ashvale

`assets/living-world/sela.svg` is the hand-authored vector master for Sela. Inkscape renders the transparent master at 120 × 120, and Pillow scales it with nearest-neighbor sampling to the 240 × 240 runtime `public/game/portraits/sela.png`. The original geometry and colors use no external resources. Both Sela placements use this portrait outside the pinned Elderhall pack.

- Runtime PNG SHA-256 `50f209e3a52c81705f4d461658dcb6ad860e9c9ae72fa02d44dc5d086623aa1d`

`assets/living-world/ashvale-leaflitter.svg` is the vector sketch for a small
96 × 32 leaf scatter. Its runtime PNG is drawn from scratch by
`scripts/draw-ashvale-leaflitter.py` with Pillow, using fixed coordinates and
the chapter's rust, ochre, and lichen palette. It is laid over walkable ground
beside the sanctuary path and is loaded by the usual scene asset inventory.

The manor's 48 × 48 oval mirror and 224 × 32 runner are original pixel art from
`scripts/draw-ashvale-interior.py`. Their steel, lichen, rust and tarnished gold
details are drawn directly on transparent Pillow canvases. The unique mirror
and rug load as props only in Ashvale Manor; other rooms keep their established
art.

## Bramble, the Woodland Dancer

The owner-approved Bramble concept attached to the **Canonical Artwork Recovery & Visual Fidelity Campaign** supplied the visual input for the replacement raster master. The dialogue bust and the shared character in the master were generated with the attached image as visual conditioning. The gait, gesture and expression sheets were derived through further reference-conditioned image production. The scene and its UI are reference material. Runtime PNGs contain isolated original Bramble artwork. [Editable raster sources and production instructions](../assets/bramble/source/README.md) · [Project license](../LICENSE)

The sprite pipeline packs the reviewed raster sources, with a shared warm grade, hard alpha, fixed foot registration and indexed palettes. It produces the 48 × 44 static sprite, the 336 × 308 atlas, six 240 × 312 dialogue PNGs and the reference and palette sheets. The typed atlas metadata, standard asset inventory and offline manifest register the runtime files. The AGES exports retain their preview-only status. [Pack script](../assets/bramble/draw_bramble.py) · [Reference sheet](../assets/bramble/bramble-reference-sheet.png) · [Character record](content/bramble.md)

## Mirefen reedlight insects

Lantern Skater and Lockwarden were drawn on separate blank 64 × 64 pixel
canvases in [the source recipe](../scripts/draw-mirefen-lanterns.py). The juvenile
has thin, widely planted legs and a small amber lantern. The adult has longer
oar legs and a larger, ribbed shell around its open lock light. The game
uses nearest-neighbor 256 × 256 RGBA exports. The artwork uses no source
images or imported pixels and is covered by the repository license.

Run `python scripts/draw-mirefen-lanterns.py --check` to verify both outputs.

| Runtime PNG in `public/game/sprites/` | SHA-256 |
| --- | --- |
| `lantern_skater.png` | `6f7e516d76b15a269f24d22d395e55105d2fde47bdd1dd4db1f4c5374dd840f3` |
| `lockwarden.png` | `3712e38768f5f5be98f2aa7ecc48644dbb0ca7081abe717353a54e3186cccb53` |

## Ashvale Manor moths

Sootmantle's scalloped wings use the colors of charred autumn leaves.
Bellmantle has taller, leaded-glass wings and a pendant silhouette. Both
original sprites are drawn directly on blank 64 × 64 pixel canvases and
exported at 256 × 256 with nearest-neighbor scaling. The recipe and artwork
are covered by the project license.

Run `python scripts/draw-ashvale-moths.py --check` to verify the runtime PNGs.

| Runtime PNG in `public/game/sprites/` | SHA-256 |
| --- | --- |
| `sootmantle.png` | `2c3d85281f5582434d0eeec9266a7e9c69c6943e3b872312a6c748e718905f0e` |
| `bellmantle.png` | `6fc29d5b47685c75b584ef8de8ff7c43ede9cc41733fc4fdf4c2338fb0272613` |

## Hollowmere scene and pose study

The December 2026 study combines original text-directed image generation,
revisions of this campaign’s own drawings, authored pixel work and
deterministic AGES brushes for composition, surfaces, illumination,
silhouette cleanup, registration and export.
The project brief supplied the places, characters and gameplay constraints.
The reference collection informed visual decisions by inspection. No
reference pixels, extracted game sprites from other titles, private
reference sheets, prompts or source declarations belong in the runtime.

* `public/game/art` contains a floor and a transparent layer sheet for
  each of 26 resolved maps. The gate fixtures, valve, parapets, damaged
  stair treads, standing lamps, stock, hearth and foliage come from the
  same original art process. The second oak master supplies the long
  branch and owlet. Original fern and stonecrop cuts interrupt the root
  line. The spring, sedge, field journal, stove, brass balance and
  copper still use the same process. Later studies supplied the beech
  canopy and approach stones, the boarded wayhouse and gate, shed plates
  and roots in Ashenbarrow and the cart cloth and damp stones on Briar
  Road. Two further original ImageGen studies supplied the camp mats,
  blanket and garland, three fossils, reeds, shells and fungus. These
  cuts are set into the ground, with AGES light masks following glass,
  stone, water and fire. The camp also has a revised pool of light for
  dusk. A separate original study of layered limestone, wrapped roots
  and chestnut leaves frames the spring at Crownpool. The fossil sits
  above the original stream. A revision of the gate approach preserves
  Elderhall’s daytime pixels. A separate lossless surface adds the
  reflected panes on the cobbles and blue light on the leaves.
  The receipt in
  [art-digests.json](../assets/living-world/art-digests.json) binds each
  set to its map snapshot, reviewed geometry annotations and scene pack.
* `public/game/poses` holds registered walking, expression, creature,
  encounter and inventory drawings. The eighteenth sheet holds six
  original chapter scenes for Lantern, Party, Pack, Chronicle, the species
  index and the shop. The nineteenth holds seven ten-frame wave sequences.
  AGES paints the crests and their shadows from original shoreline masks,
  palettes and seed values, then registers them to the matching cells.
  The twentieth sheet holds twelve original sixteen-frame sequences.
  AGES draws rain, leaves and embers from hand-placed contacts within
  64 × 64 masks. The artist's script adds broken reflections, curling
  flame tips and steam at the lip of the pot. They share the registration
  of the source drawing. The twenty-first sheet follows sixteen
  currents across seven maps, including two distinct reflection paths
  at Meridian Well. Broken rings gather the violet of the west crystals.
  The east channel carries a line of scattered turquoise. Crownpool uses
  a new original cascade, spray, limestone shelf and shallow water study
  at the eastern fork, over the same mapped bank. The foam, small
  falling droplets and reflected
  light follow original masks and timing curves. No part of the
  backdrop enters the sheet. Dewslime and Hollowowl each have a
  four-frame reaction at the seep or perch in the field sheets. The
  [pose ledger](../assets/living-world/pose-digests.json) preserves the
  originating package digest and its **PREVIEW_ONLY** disposition.
  The underlying license evidence is declared and unverified.
  Two ImageGen revisions use earlier original project sheets as inputs.
  The first reworks Briarling’s crown and gestures from the Grove study.
  The second reworks Blighted Gravepup and Ashforged Ironnewt from the
  earth battle study. The other actors keep their registered drawings.
  Three new enamel marks use a separate written brief. The private records
  trace the original inputs and the replacement rows to the two exports.
* `public/game/landscapes` has 15 painted battle settings. The floor
  contact and crop are selected in `src/game/render/landscape.ts`.
  [Plate receipts](../assets/living-world/landscapes-digests.json) record
  dimensions, file hashes and decoded RGBA hashes.
* `public/game/surround` contains 26 tree, cave and room extensions and
  foregrounds. The moon, flask, shield, antlers and scales distinguish
  five roofs. Apple blossom, willow and pine continue the edges of the
  outdoor maps. Russet branches, marsh reeds and fir tips carry the
  regional colors beyond the playable area. Battlements and cellar
  fittings pair with their own approaches. Cave variants include exposed
  minerals, aqueducts, crystals and volcanic rock.
  The [surround ledger](../assets/living-world/surround-digests.json)
  records those files separately.

This is a review candidate. Project use and integration were requested by
the owner. Retain the private master, recipe, source records, permissions
and comparisons to evaluate that declaration. A successful export or
visual review alone does not establish commercial rights or release
approval. See [the in-game review workflow](SCENE_ART.md).
