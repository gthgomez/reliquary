# Hollowmere Ascendant candidate

The campaign began at `5c895f0ce1ad77fd688bca90f7895be3125c1eb9` on November 29, 2026. GitHub showed PR #73 merged into `main`, with a successful Vercel deployment status. PR #72 was the sole open pull request and concerned the project memory discovery link. The campaign branch is `campaign/hollowmere-ascendant`.

The current build keeps Elderhall world revision 5 and writes save version 6. The existing per-origin writer lock and save backup format remain in use. The main journey retains its original storage keys. New slots scope the same reader, writer, backups, forward archive, and naming drafts to their own keys.

## Playable changes

| Area | Candidate behavior |
| --- | --- |
| Battles | Touch previews a skill, item, sigil, or party member before confirming the named action. Mouse and keyboard can execute the selected row directly. Fainted members remain inspectable. Binding and accuracy readouts come from the engine. |
| Chronicle | Committed play records sightings, defeats, binds, escapes, attempted binding, travel, blocked travel, trade, item use, skills, combat outcomes, interactions, and discoveries. Selected display titles leave earned effects active. Lineage bonuses affect owned companions already in the party or storage. |
| Mastery | Lineage damage totals are +1% at 10, +2% at 30, +3% at 50, +4% at 100, +5% at 250, +7% at 500, and +10% at 1,000. The candidate adds +20% total at 10,000 and +100% at 100,000, then another percentage point per 1,000 defeats. Owned lineage attributes increase by 0.1% per lineage defeat. Earned travel pace increases 1% per 1,000 committed tiles and is optional. The game's ordinary creature level curve still ends at 40. |
| Companions | Travel, battles, training, and cottage care build bond. Used techniques gain accuracy and continuing damage bonuses. Moonlit palettes are cosmetic. Evolution preserves the creature's existing identity and appends its previous species to its history. An optional first-boss unlock grants living reserves one third of base EXP while keeping participant shares intact. |
| Elderhall | The inn advances the clock to the next dusk or dawn. After dark, Tallow and the watch lamp appear with localized lighting and east-verge wildlife. The Warden's Lamp grants a one-time Relic Sigil, Restrain for bindable wild battles, and a Chronicle achievement. |
| Trading | Each merchant and item has its own trade record. Prices shown in the shop use the same quote as settlement. The stocked-goods spread prevents guaranteed currency gains from buying and reselling the same stock. Non-stock loot retains continuing resale premiums. |
| Home | Rowan's cottage offers a Lodge Ledger after the first pact. The ledger links to storage and the Chronicle, and rest heals and tends companions and advances to dawn. Tending builds bond when a companion needs care. |
| Trials | Crownpool offers an optional post-story rematch. It opens with Bogslime and its planned Soak, then the Slime King. The first win adds a Relic Sigil. Repeat wins award crowns, a Thorn Sigil, and a Panacea. Panacea restores full HP and can be sold as an unstocked item. |
| Journeys | The title offers two additional slots, an explicit carry option for Chronicle titles and mastery, and an optional seed for repeatable wild encounters. Existing journeys keep their bytes when another slot starts. |

The upper bounds in save validation are representation limits for exact JavaScript integer arithmetic. Probabilities retain valid bounds and the renderer continues to resolve steps individually at earned travel pace. Weather, travelling wildlife, custom challenge rules, branching evolutions, procedural expeditions, and additional authored regions remain future content. The lodge uses the existing cottage. Nursery, gardening, and decoration remain proposals.

## Qualification

- `npm test`, `npm run typecheck`, `npm run lint`, and `npm run validate:content` are the core checks. Controlled fixtures load 100,000 lineage defeats and 3,000,000 traveled tiles and verify continuing ranks and real movement collision. Other cases cover invalid seeds, a malformed Chronicle, saturated purse and inventory, and v5 migration. The same deterministic battle consumes identical draws and resolves identically under Normal, Fast, and Instant.
- The three starter journeys use the actual Start, pact, naming, movement, battle, reward, and Continue interfaces on a probe-free static build.
- `elderhall-revisited.mjs` walks from the cottage through the first pact, buys rest until dusk, inspects the lamp, validates the visible Chronicle count, reloads, and enters a Hollowowl encounter with a pinned draw.
- `crownpool-rematch.mjs` starts from a controlled v5 Crownpool record and plays the story boss, opt-in EXP sharing, and two rematches. It tests reloading a reward receipt before dismissal and records Bogslime actually using Soak on the first turn.
- `lodge-ledger.mjs` resumes a controlled historical cottage save and uses the ledger to heal a wounded companion, earn bond, and advance to dawn.
- `seeded-wildlife.mjs` turns the same seed and tile into a Moonlit Gutterrat twice, with menu activity in one playthrough. It compares individual values and verifies binding and the reload receipt.
- `save-v6-transition.mjs` creates a v5 record on the approved build, upgrades it on the same origin, verifies a byte-exact export from the older build, and rolls forward.
- `title-consent.mjs` verifies separate journey keys and opt-in Chronicle carry, with 200% text and mouse and keyboard on compact screens.

The campaign used seven GPT-6 Luna workers for the Drive and visual review, remote discovery and trials, independent play, battle UI, world art, and Chronicle and companion pieces. The principal coordinated the shared engine and save schema, integrated the worker changes, and ran gameplay on the local headless Chromium build.

## Local build

Install the pinned dependencies. Package the local probe-free candidate with `node scripts/build-web.mjs --candidate` and verify it with `node scripts/assert-production-web-shell.mjs` and `npm run verify:web:runtime`. Serve the static directory with `node scripts/browser-regression.mjs --serve-only 4176`.

The local candidate packaging flag is rejected in CI and on Vercel. The default build still checks the approved runtime digest. The campaign keeps its artifacts on the integration branch and in local evidence. Production approval requires a new release record and publication decision tied to the reviewed artifact.

## Brain sources

The campaign read the current Google Drive sources. Start Here was revision 10, Combat revision 2, Chronicle revision 3, Visual Bible revision 5, and Endgame revision 2. The visual reviewer inspected the 22 private atlas references. The atlas remains private inspiration and its images are absent from the game pack.

## Qualified game and evidence

- Game commit `d8110bc79de80698579934ffb4c1b8ce3b58145a`
- Probe-free static artifact SHA-256 `cc87b13e85f65a868ce44d3d72fffb3f05232e32b6e721d43dc8ae3285900f26`
- Existing live bundle `index-wt7bnXUG.js` matched the approved build from the starting SHA.
- Local preview `http://127.0.0.1:4176/` served the candidate entry `index-BZLUj-7Z.js`.
- The build and evidence ZIPs are separate. The evidence index names the build and scene for each capture group. The incremental Git bundle includes the campaign history and expects the starting commit in the receiving repository.

The game and core suite passed 541 tests, up from 504 at the starting revision. Typecheck, content validation, shell validation, the production runtime probe check, PWA verification, and nine offline-worker tests passed. ESLint reported zero errors and 13 warnings. The authored creature-art integrity and approved Elderhall geometry checks passed during packaging. The local candidate option was rejected with simulated production settings.

The Chromium regression scripts ran in four partitions. Their other 26 checks passed on the integrated gameplay build. The 27th check, offline recovery, passed on the final build after the reconnect repair. The final renderer overlap check kept six pixels between the sprite reserve and the command area at all five tested phone viewports. A targeted battle-stage rerun qualified the last portrait text repair. The service-worker update and save-veto journey passed in the partitioned run and in a diagnostic run on the final game revision. Other runs on both revisions timed out waiting for the save-failure warning. The diagnostic run captured the new controller, visible warning, retained live state, and successful save and reload after storage recovered. Update-veto timing remains open for stable hosted qualification. The evidence index names the files and build revisions.

Chromium 156 on Linux played all three fresh starter routes. Browser checks covered the dusk route and Hollowowl, the Moonlit binding and reload, separate journey slots and the carry option, two-page save write authorization, old-save upgrade and rollback export, battle party switching, shop quotes and separate loyalty, and offline evolution. The story boss and two Crownpool echoes were exercised from a controlled historical save. The ordinary UI handled their offers and battle settlement. The approved baseline and an earlier candidate both timed out after deliberate manifest eviction and reconnect. The final PWA check passed after queuing reconnect preparation behind an in-flight cache check, including cache repair and interrupted initial download.

Independent screenshots reproduced a clipped journey action, a floating lamp frame, short-landscape rows clipped by their scroll viewport, hidden landscape Details, and clipped Chronicle copy at 200% text. The corrected captures show the journey action, connected lamp and lighting, full selected battle details, and the compact Chronicle label and achievement. The 640 × 320 disclosure scrolls within the details panel. At 200% text the selected technique has a full-width row above Details, Use, and Back. The complete two-technique list and its touch controls fit in the 320 × 568 portrait test. The command-phase Details disclosure remains directly reachable there. The established title and battle background art retain their more painterly treatment. The current night grass still leans olive.

The viewport matrix covers 320 × 568, 390 × 667, 390 × 844, 412 × 915, 640 × 320, 844 × 390, 1280 × 800, and 1440 × 900. Enlarged-text checks include 320 × 568 and 640 × 320, with real touch and keyboard paths in battle and title screens. Physical-device and cross-platform qualification remain open.

The public bundle grew from 188.29 kB gzip to 201.28 kB gzip, with 149 offline precache entries totaling 5.49 MB. A single local broadband-profile sample reached fresh playable state in 1.79 s on the approved build and 2.70 s on candidate `e3c015f` before the final compact layout adjustment. The runs shared the cloud host with other QA processes. Two additional exact-scene runs on portrait-fix build `8d02834` reached playable state in 4.48 s and 6.72 s during parallel qualification. Browser instrumentation recorded the input path and a successful continuation. These samples provide a regression baseline for a quieter hosted run. In the enlarged compact battle HUD, a second element name can still be abbreviated in the status card. The action preview displays the actual matchup.

No campaign pull requests were opened or merged. The live Vercel release stayed at the approved baseline throughout the campaign. The new game reached local qualification. The owner’s publication decision and a new pinned release record remain for production.

## Agent and source continuity

| Worker | Work and evidence |
| --- | --- |
| `design_records` | Current Drive records, private atlas, independent visual comparison, and guarded append and readback of candidate notes in all four private design Docs. |
| `remote_baseline` | GitHub and Vercel baseline audit, rematch definition, seeded wildlife primitive, and independent Crownpool and Lodge browser checks. |
| `baseline_qa` | Baseline and candidate starter, title, and natural Elderhall runs. Reproduced compact clipping and confirmed repaired discovery and encounter behavior. |
| `combat` | Touch action preview and confirmation, full Details, compact selection layout, and natural portrait and landscape evidence. |
| `world` | Dusk clock and ecology, original watch lamp and lighting, grounded visual repair, and focused world tests. |
| `chronicle` | Event reducer, award and title rules, Chronicle panel, and large-count fixtures. |
| `companions` | Bond and skill development presentation, isolated journey storage and selector, and independent carry and seeded slot qualification. |

The provisional post-1,000 lineage effects, travel pace slope, bond power slope, and merchant resale curve are recorded as candidate tuning.

## Remaining qualification and content

| Area | Candidate boundary and next dependency |
| --- | --- |
| Battles and mastery | The current campaign adds Restrain, engine previews and one telegraphed trial opener. Extending boss tactics and ceremony coverage would benefit from more authored encounters and a comparison of outcomes across presentation speeds on those encounters. Ordinary creature levels still finish at 40. The continuing effects come from lineage, bond, and practiced skills. |
| World and art | Elderhall provides a complete first revisit and one authored rare-night habitat. Weather, wildlife movement beyond authored encounters, regional variants, environmental puzzles, field abilities that change navigation, and new maps need art, content, and collision and story-path checks. |
| Lodge and trials | The cottage ledger and Crownpool echo use the existing maps. A separate sanctuary area, wider care and training, and an authored expedition need rooms, objectives, and repeat and reload checks. |
| Replay | Extra slots support Chronicle carry and seeded encounters. Other carry categories and vows or permanent retirement need end-to-end reachability and recovery qualification before exposure. |
| Release | Verify the timed service-worker update case on a hosted preview and test physical phones before publishing a new approved artifact. The campaign collected Linux startup traces under shared load. Broader startup and long-session performance measurements remain open. |

## PR #74 follow-up — design alignment and qualification

This follow-up preserves the owner-approved uncapped single-player progression direction in the Living Chronicle (RQ-DES-02 revision 2). The 29 November hosted run 46238427360 failed on the exact artifact approval mismatch and a Chapter One fixture that treated aria-disabled companion rows as eligible. Vercel also rejected the same unapproved digest. Review builds now have explicit preview and pull-request qualification lanes; production and unknown hosted contexts retain the accepted digest check. Existing world/portrait approval, source and precache integrity, and probe exclusion checks remain mandatory. No new production approval is recorded.

Status mastery now tracks the source lineage and status together. Historical unscoped observations remain visible without inventing a source or granting global immunity. Purchase expertise continues past early ranks and legitimate high-mastery trade may become profitable; paid purchases retain a one-Crown floor and the transaction rejects invalid inventory or unsafe purse values. The exact discount curve is provisional tuning, not a new owner-approved threshold. Additional merchant perks beyond currency granularity, lineage mitigation/dodge, kill-earned source-specific resistance, exact-species mastery, deeper tactical screens and authored contracts remain follow-up design work.

The hosted qualification workflow runs five Ascendant-specific journeys against the probe-free build and checks v5-to-v6 rollback with the preceding approved artifact. Physical device coverage, service-worker update warning reliability, hosted status, and owner visual acceptance remain separate gates. A passing preview does not authorize publication.
