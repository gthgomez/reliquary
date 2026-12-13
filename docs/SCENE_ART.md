# Reviewing Hollowmere in play

This branch carries a visual study for world revision 5. It keeps the game
in charge of collisions, map changes, encounters, timing and saves. No AGES
installation, private file, generator or network service is needed to run
the game. The approved production artifact is still pinned separately.

## Play the study

Read [the Hollowmere visual bible](design/VISUAL_BIBLE.md) before
comparing scenes. It connects the private atlas IDs to original drawings,
player decisions and the landmarks that should survive each camera crop.

Use Node 24 with the lockfile and a local Chromium channel supported by
`tests/browser/helpers.mjs`. Run each command from the game root and check
its result before continuing.

```sh
npm ci
node scripts/build-web.mjs --candidate
node scripts/assert-production-web-shell.mjs
npm run verify:web:runtime
```

The local build prints a SHA-256. Preserve this candidate before running
other build tests. Serve `.vercel/output/static` on a dedicated loopback
origin. Use a separate browser profile for each comparison. A service
worker from another build at that origin can change the observation.

For automated review, supply that digest in place of SHA and a **new**
directory outside this checkout in place of each output. Set
`VITE_ELDERHALL_CANDIDATE=1` in the test process for its Node-side map
and inventory readers. The scripts refuse a mismatched static build.

```sh
node --experimental-strip-types tests/browser/pact-art.mjs .vercel/output/static SHA OUT-pact
node --experimental-strip-types tests/browser/scene-art.mjs .vercel/output/static SHA OUT-maps
node --experimental-strip-types tests/browser/creature-art.mjs .vercel/output/static SHA OUT-battles
node --experimental-strip-types tests/browser/illustrated-menu.mjs .vercel/output/static SHA OUT-menu
```

* The pact route starts three fresh games with ordinary keyboard or touch
  input. It approaches each starter, uses all three return lanes across
  the runs and checks the offline cache by decoding the selected images.
  On first arrival, the title must name the Grove even if the village
  discovery had to wait for a save notice. Read the short sign and check
  the distance to Close, then follow the longer pact conversation.
* The scene route starts from prepared saves and holds the encounter roll
  fixed. It steps in both directions, verifies the saved coordinates and
  records animation frame intervals. In a candidate run, the entry report
  gives the last layer and player decode times relative to the first frame
  with the world visible. Positive times flag possible late transitions.
  Inspect the clip as well. Use a single named view to record touch video.
  Pass map IDs to focus a run. Extra
  views include `grove-oak`, `grove-sign`, `elderhall-market`,
  `elderhall-lamps`, `crownpool-echo` and `crownpool-grate`. Add
  `-midnight` to any outdoor map ID for a deep-night walk. Use
  `grove-dusk` and `grove-dawn` to cross each threshold with one step.
  The Grove and Wildwood midnight walks also sample the light under a
  moving figure. The Grove also checks how much night shade stays on
  Briarling. Keep those pixel checks separate from a timing baseline.
* Use `elderhall-tallow` to read the lamplighter's story while the portrait
  sheet is held back. At 200% text in short landscape, scroll down before
  it arrives. Keep the reader's place through the first page, stay in the
  same layout for the second and check the portrait at the next meeting.
* Walk the banks with `crownpool-spring`, `crownpool-stones`,
  `mirefen-reed`, `mirefen-pier`, `westroad-brook`,
  `reedcrypt_reservoir-canal` and `briar_road-seep`. Compare the same
  step after dark in `briar_road-sleep`. Each wet patch has a separate
  mask. Inspect the wave as it meets the stones and timbers. It should
  begin on a completed step, expand under the actors and vanish. Test
  still water with `SCENE_ART_REDUCED=1` or `SCENE_ART_DRY=1`. The
  latter interrupts the optional animation sheet only.
* Try `crownpool-flow`, `crownpool-fork` and `crownpool-falls` at 9 a.m.
  Look for the stream around the shrine, the beech on the west bank
  and three ribbons falling from the eastern spiral. Compare the same
  eastern fork in the shower with `crownpool-brim`. Water and rain have
  separate clocks, lighting and files. Walk the upper bank from both
  sides to check that the crest passes in front of the traveler.
* Check the other surface patterns at `mirefen-flow`, `mirefen-bracken`,
  `westroad-flow`, `hollowmere_underway-flow`, `meridian_well-flow`,
  `meridian_well-blue`, `reedcrypt_intake-flow`, `reedcrypt_intake-spill`,
  `reedcrypt_intake-basin`, `reedcrypt_reservoir-flow` and
  `reedcrypt_reservoir-sluice`. Pause on one ripple and look for its
  contact with a lily, a beam or a lip of stone. A missing sheet should
  leave the banks, water and path in place. In reduced motion the game
  skips optional water, ripple and atmosphere requests.
* At 2 p.m. compare `crownpool-rain` with the clear noon walk in
  `crownpool-fair`. Check `mirefen-rain`, `wildwood-rain`,
  `briar_road-rain`, `grove-leaves`, `autumn_sanctuary-leaves`, `autumn_sanctuary-bough`,
  `briar_camp-fire` and `ashenbarrow-coals` at normal speed. Each
  drawing stays registered to its water, path, bough or source of heat
  as the camera moves. The player and nearby figures must remain clear.
  Watch the chestnut leaves turn from a thin edge to a broad, veined
  face in the Grove and the sanctuary. Check both scales of movement.
  The browser test follows the ground and the moving traveler between
  tiles. At rest it samples the finished canvas against the surface
  before each leaf draw. At least six poses per site must change fourteen
  pixels with source alpha ≥ 155 by 54 levels in a color channel. Inspect
  the silhouette in motion too. The count alone cannot tell whether
  the leaves look convincing.
  Try the same walks with reduced motion, with `SCENE_ART_DRY=1` to
  interrupt the atmosphere sheet and in fallback mode. The new
  marks should disappear in all three cases. The existing field clock
  brings the rain in from 1:15 p.m. and out by 3:15 p.m. The twelve
  minutes at either edge make the change gradual. No gameplay effect
  or save data accompanies the shower.
* Use `SCENE_ART_LARGE=1` for 320 × 568 and 568 × 320 arrivals at 200%
  text. Add `SCENE_ART_VIEW=desktop` to repeat at 1280 × 800 with keyboard
  input and the same text size. Try `wildwood-north`, `elderhall-north`, `briar_road-north`,
  `ashenbarrow-north`, `grove-north` and `home-north`. Compare the drawn player
  with each line and check the Lantern and touch targets. A room title
  can occupy its illustrated roof above the inset play surface. A short
  view can place Rowan between the two lines. If movement leaves room
  for the name alone, the full description remains in the announcement
  and at the foot of the Lantern. Classic and Compact keep the place name
  on the HUD, leaving the arrival space for the description. If neither row
  fits, the announcement stays accessible and the Lantern retains both.
  The title never moves the camera. Check the map name and Objective
  button with `SCENE_ART_TRACKED=classic`, `compact` and `immersive` at
  regular and enlarged text sizes. In Immersive the name appears in
  the painting while the directions stay above the left controls.
  Check the full accessible name, open Objective and return to the same
  button. Walk both ways during the title.
  With enlarged text, set `SCENE_ART_LANDSCAPE=636x320` to run
  just that size. Repeat at `590x320`, `650x320`, `718x320`, `740x360`,
  `812x375` and `844x390`. Check the two rows of figures at the narrowest
  sizes and the switch to one row as the gap between the controls grows.
  At `grove-north` save with all three companions in view. The receipt
  and story can use the clearing between Rowan and the stones when
  the lower edge would hide Emberkit or Briarling.
  On `elderhall-north`, check the letters between Rowan and the
  crest where the painting fills the whole screen height. Test the same
  route at night with `elderhall-watch-north`. Keep Gateward's boots
  clear of the story as well as the save notice. Check both after
  stepping down the road and back.
  On the return step, save through the Lantern. The confirmation can
  use an empty band above the illustration or sit along the lower edge.
  Read it beside the actual character and touch controls. In Elderhall,
  keep the whole gate in view. The test follows the gate's left post,
  which spans its full height. A warning with recovery buttons stays put.
  Try `elderhall-watch-north` with enlarged text and Classic. Keep the
  moon, Objective control, five-digit crown balance and three-digit
  health readable. Watch Gateward at the lower end of the street.
  Below the thumb controls the story can use both rails. A centered
  receipt that would cover a resident can use a free lower corner.
  Confirm the full message stays visible after returning and saving.
* For the border, walk north on Briar Road. At the last bend, take two
  steps to the right of the central crossing. Walk north onto the last
  row, then one step right and back. Repeat at the southern end of
  Wildwood. Where the leaves part, the traveler should remain visible
  and the rest of the frame should stay still. Return to the center and
  cross. Confirm the road, destination and world time in the save.
  With the Classic panel and large text, look between the panel and the
  top of the map. The camera can reveal a strip of the distant painting
  above the floor. The nearest 24 logical pixels turn the material of
  the floor into shade at its original density. The rest uses the same
  regional art as the margins. The strip is scenery beyond the map and
  adds no collision, movement or save state.
  Include `reedcrypt_reservoir`, `westroad` and `home-north`.
  In the cellar, Warden’s Hall and Ashvale Manor, compare the exterior
  threshold with the floor as the camera pans. Use `warden_hall-side`
  and `ashvale_manor-side` to include horizontal movement.
  Repeat both routes at double text size. At the hall, check the
  actual figure on the carpet while the arrival text is visible. The
  heading and story should leave Cael's face clear as well as the
  traveler's. With enlarged type on desktop the heading alone may
  need to move. The story can move with it onto the carpet.
  Try `warden_hall-carpet` at 320 × 568. Walk two steps toward Cael
  and back. The story should move below Rowan as he crosses the center.
  Try with and without `SCENE_ART_REDUCED=1`. The walk checks each
  browser animation frame while the title is visible, including the
  turn. Each `carpetFrames` row records the timestamp in milliseconds
  and the screen positions of Rowan's head and feet, the heading and
  the story, in CSS pixels. A hidden line uses null. Compare `stepImage`
  to the SHA-256 of the first saved step capture (`-step.png`).
  Follow the bronze wings through both streams of light beside the rug.
  From the manor entrance, look for the reflected window on the left.
  Its lower edge crosses the little blue flowers beside the chest.
  Use `ashvale_manor-chest-left` and `ashvale_manor-chest-right`
  to open it from either side. Try again before turning away. Save,
  restart and cross its former position both ways. Check the flag, time
  and the single Relic Sigil in the save. The boards should run through
  the weeds without a rectangular patch of older floor. Check the
  reflection at the oval mirror again after the story changes.
* In Briar Camp, enter from the west. Talk to Patch on the woven
  mat, walk past the cooking braid and check the tent by daylight and
  after dark. In Ashenbarrow, cross the fish impression and follow the
  east rock face past the spiral fossil. Confirm the stair, the grate and
  the hearth are distinct. In Reedcrypt Reservoir, approach the inscription
  and walk up the center. The pale shelf fungus belongs to the broken pipe.
  The plants on the right still mark wet encounter ground.
* The encounter route prepares party and encounter conditions. Walk or
  use a landmark, then play the turn. The illustration route checks both
  normal and enlarged text. Look for six illustrated chapter headings,
  including the field guide, shop and party. Spare space beside the title
  determines whether the picture appears. At 200% text on a short screen
  check the shop tabs, the first product and the Sell quote. The fallback
  route keeps the labels and controls without the new portraits, products
  and chapter pictures. These are separate from a new-game journey.
  Use `SCENE_ART_IMMEDIATE=1` on the encounter route to move as soon as
  the world opens. The test records any missing plates or poses at the
  command and again after the turn. Use `SCENE_ART_LARGE=1` on the pact
  route to read the scrollable pages at 200% text.
* Set `SCENE_ART_VIEW` to `portrait`, `landscape` or `desktop` for maps
  and encounters. Use `SCENE_ART_REDUCED=1` for their reduced-motion runs
  and `SCENE_ART_VIDEO=1` for journey clips. Set `SCENE_ART_MODE=fallback`
  to interrupt the artwork requests in scene, encounter or menu tests.
  Use `baseline` with the preceding build for scene comparisons.

Compare the same camera, time and save. Watch the hero under the oak,
between the inn and shop, and through each doorway. Look for a single
visible base per tree, a walkable path at every exit, light that belongs
to the architecture, planted feet, and a readable first command and menu
entry. Inspect the clip at play speed and take a still during overlap.
Retain a weaker result as evidence. A green test cannot judge the art.

## How the layers reach the game

The offline workflow uses the AGES art study, scene pack and pose study
modules with the pinned Python dependencies from that checkout. Put AGES
on `PYTHONPATH` for these tools only. Work outside all published folders.

After a pact, look for the small enamel mark on the chosen stone. Return
offline, approach from the south, step onto the mark and walk east again.
Check the two remaining animals, the sign and the party. Older saves with
no recorded choice and saves with conflicting marks keep the stones bare.
Repeat with reduced motion. Compare Briarling’s berry crown with its guide
entry. In battle, watch the weight shift before Blighted Gravepup howls
and the arc of the heated tail on Ashforged Ironnewt.

Export resolved maps from the game. The current studies use minute 540
and four story flags, except the pre-pact Grove, which uses no flags.

```sh
node --experimental-strip-types scripts/export-ages-geometry.mjs --all --out CURRENT --world-revision 5 --minute 540 --flag starter --flag boss_slime --flag westroad_watch_first_win --flag sela_pledged
node --experimental-strip-types scripts/export-ages-geometry.mjs --map grove --out CURRENT --world-revision 5 --minute 540
```

Keep the reviewed snapshots in `geometry/` beside a private scene
selection. Each JSON array element names an `id`, relative `root` with
`review.json` and `pack/`, and the selected `geometry`, `review` and
`pack` digests. The optional `replace` object maps a layer name to a
decoration ID or a dictionary of IDs and exact counts. For the Grove the
`pact` underlay claims `grove-ritual`. Annotate what the painting
actually shows before export. Review the paths, masks, anchors, overlaps
and lighting against play captures.

The private pose selection names each sheet's `id`, `root`, relative
quarantine manifest `candidate` and selected `package` digest. Its
`runtime/` directory must match the export plan, including declared
source scope and status. Each named animation has a common bottom-center
registration and integral durations. The four combat poses share one
extent so a crouch cannot grow to the height of a standing pose.

```sh
python scripts/import-scene-art.py SCENES.json CURRENT OUT-scenes
python scripts/import-pose-art.py POSES.json OUT-poses
python scripts/check-art-handoff.py SCENES.json CURRENT POSES.json
```

Both importers create new directories. Review their result before updating
`public/game/art`, `public/game/poses`, the two generated TypeScript
catalogs in `src/game/render` and the corresponding ledgers in
`assets/living-world`. Only the WebP sheets, coordinates and public
digests belong here. Keep the raw study, selection, permissions, source
files and reference materials separate. Background plates have a marked
contact line in `landscape.ts`. The decorative foliage uses a separate
ledger and cannot receive input. The lossless encoder tries a second,
slower search when the first pass reaches 300,000 bytes. It keeps the
smaller result and decodes it to check every RGBA value, including
the color beneath transparent pixels.

The living art tests check inventory,
container structure, placements, coverage and timing.

## Entry, distance and occlusion

The web preview hints at four walking frames during script loading.
A browser can hold a hint open after a timed-out request. The limit
leaves room to retry on a six-connection origin. The scheduler still
checks and decodes all sixteen before Start. To test recovery, hold six
different walking frames until the first page of the story appears.

The title warms the floor, object sheet and visible cast of the selected
destination. The same small set travels with a door transition. The two
speculative request slots have lower priority than ordinary entry assets.
The game can still open a save with both new layers stalled. Retrying the
visible title illustration can proceed independently. Active map art
and the nearest two exits stay in memory. The scheduler releases distant
scene and encounter paintings without evicting the offline copy.

On Start, queue the ground and buildings at the cottage's only exit
together before audio setup. Transfers can start immediately in free
slots. Cottage images already in progress keep their slots. The limits
stay at two speculative requests and five requests overall.

Loading an existing save skips this step. A failed
prefetch can be retried on entry. If the prefetch becomes an encounter
request just before a transient failure, give it one more attempt too.
A missing asset or an offline response still ends that attempt.

In the cottage, the first exit takes precedence over the Pack pictures.
Walk through the door immediately after the three opening pages, then
compare with a journey that visits the bookshelf first. Measure both
the first responsive frame and the last image to appear. In a complete
scene, the opaque floor covers the whole map. Only the remaining ground
decorations need to draw above that floor. The old base tiles still draw
when either new sheet is unavailable.

On Briar Road, approach the stone seep by day and Cedar Perch after
dusk. Stop one tile away and back up to four tiles. The Dewslime draws
in its pearl. The owl turns to look at you. Reverse the walk to reverse
the sequence. Step one tile farther and the idle animation resumes.
The animals stay still in reduced motion. Only Observe
can record a sighting at the site. Check the survey reward, save and
reopen the field entry. See `tests/browser/briar-survey.mjs`.

The open gate keeps Rowan's full silhouette. Under the seven roofs and
high foliage, a soft reveal follows the head and coat. On the north trail
in Binding Grove, look for the coat behind the arching bough. The boots remain
behind the roof tiles and the roots. Bramble keeps the approved still,
gesture sheet and registration.
On tall screens, village roofs, battlements and cellar shelves extend
into the margins. Open the same rooms in portrait and landscape. Check
the doorway, threshold, first step and return at the same time of day.
Use the portrait `elderhall_cellar`, `warden_hall-side` and
`ashvale_manor-side` walks to compare the exterior step to the in-game
exit before and after a sideways step.

The light on the oak, water, metal, cloth and masonry follows the same
map anchors at every camera position. Eight open-air scenes have a
`vesper` layer. The village and marsh keep their own lamps. The clock
selects the intensity, while quest flags control the separate story
lights. In the first composition test, the pale path at the Wildwood
fork covered most of the traveler. A single reusable viewport surface now
holds the visible light. The painter cuts out the alpha of each actual
actor frame before applying that light over the night colors. One fifth
of the distance shade remains on the opaque pixels of creatures and
villagers beneath the general wash. Rowan carries the light source. Check
all three companions on the stones, both guards and the fork in motion.

Elderhall keeps its night light in `elderhall-lights.webp`. Start the
first trip in daylight to see the ground and buildings arrive together.
Compare `elderhall-market` with `elderhall-lamps`. The timing record
uses visible layers for `paintingMs`. Check `lightVisible` alongside
`lightMs`, which stays null if the separate sheet has yet to decode
at that observation. With `SCENE_ART_TRACKED=classic`, use
`elderhall-first-light` and `elderhall-evening` to cross 07:00 and
17:00. Compare the entry minute with the later clock after two steps.
Both routes measure the reflected light on the final canvas before walking
and after the clock crosses the boundary. The desktop route uses
WASD. The phone routes tap the directional controls. At the apothecary,
check that the story clears the townspeople. A line that moves to a
thumb rail must have a resident in its way at the center.
Keep the floor and buildings visible if a light
request fails or arrives late. Walk along rows 12 and 14 on both
sides of the lamp base at (20, 13) with the sheet blocked. Check that
the reflections reach the stone below the inn and that the trade signs
stand out against the cooler grass. Other maps carry their light in
the same sheet as their props.

In Crownpool, walk from the north ledge toward the shrine and back.
The forest above the terrace can fill up to three quarters of a tile
on approach. Check that the distant river stays aligned as the camera
follows Rowan. Look for a clear line of dry ground under the ledge.
In the Well, the west pool has violet rings. A narrow silver reflection
runs through the eastern channel.

On the upper bank in the Underway, the eastern cell is water. Walk south
from (8, 3), then back. In the Well compare the east channel with the
pool on the west side. The test records changes immediately after the
painted mark and again at the end of the frame. This excludes later
overlays that replace its colors. Look at the actual moving water to
judge how the marks break up and fade.

The browser regression suite measures both the illustrated battle frames
and fallback stills. It follows a source crop into its offscreen canvas
and samples opaque bounds after fonts and the status cards settle. A clear
but almost invisible sprite fails the check. Inspect the two short-screen
examples again at 200% text with the save notice and the skill list open.
The late encounter includes both affinities on each card and three-digit
health and mana. At 200% on the smallest screens, a percentage takes
the place of a four-digit experience fraction. The meter and card keep
the exact values. At 320 × 568 the test also forces a storage error.
The warning must stay above both silhouettes while the commands remain usable.

## Recovery and release

A missing floor or overlay restores the whole earlier terrain, decoration
and object path together. Missing poses and plates fall back independently.
The feature adds no save fields. For rollback use the prior complete build
on its own origin and compare an exported save without overwriting it.
Never mix a new catalog with an older service worker. Follow the
[release record](ELDERHALL_CANDIDATE.md) for any production change.
Study export, browser qualification and source declarations do not grant
publication permission. See [provenance](ASSET_PROVENANCE.md).
