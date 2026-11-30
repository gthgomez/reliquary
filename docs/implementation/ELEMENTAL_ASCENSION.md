# Elemental affinities, legendary creatures and Ascension

## Owner direction and implementation base

Natural rarity determines starting potential. Individual development, mastery and accomplishments determine earned power. Use the existing single-player engine, Chronicle, save and world. The draft is based on Hollowmere Ascendant PR #74 at `810e6174d0680bf07458e20bc9660b75d141b496`. Production was independently verified at `5c895f0ce1ad77fd688bca90f7895be3125c1eb9`. PR #72 affects contributor documentation.

The affinity IDs used before this campaign are stable. The new labels appear in the interface and historical terms can remain in names and authored lore. All existing species, technique and evolution references are preserved.

## Effectiveness

Rows describe attacking affinities. Strength is 1.75×, resistance is 0.5× and every other pair is 1×. Defenders with two affinities multiply both values, so the range is 0.25×–3.0625×. Same-affinity techniques retain the existing 1.25× bonus. Weakness summaries use the incoming matchup, including dual cancellation.

| Affinity | Stable ID | Historical name | 1.75× against | 0.5× against |
| --- | --- | --- | --- | --- |
| Fire | `ember` | Ember | Grass / Metal / Ice | Water / Earth / Dragon |
| Water | `tide` | Tide | Fire / Earth | Grass / Wind / Ice |
| Grass | `verdant` | Verdant | Water / Earth | Fire / Dark / Poison |
| Earth | `stone` | Stone | Fire / Wind / Lightning | Water / Grass |
| Wind | `gale` | Gale | Grass / Dark / Poison | Earth / Metal / Ice |
| Lightning | `lightning` | — | Water / Wind / Metal | Earth / Grass |
| Ice | `ice` | — | Wind / Grass / Dragon | Fire / Metal |
| Neutral | `neutral` | — | — | Metal / Spirit |
| Metal | `steel` | Steel | Earth / Wind / Ice | Fire / Light / Lightning |
| Poison | `poison` | — | Grass / Blood / Neutral | Metal / Earth / Spirit |
| Blood | `blood` | — | Neutral / Dragon | Poison / Spirit / Metal |
| Light | `light` | — | Dark / Metal / Spirit | Celestial |
| Dark | `umbra` | Umbra | Light / Grass / Arcane | Wind / Spirit |
| Spirit | `spirit` | — | Neutral / Blood / Dark | Light / Arcane |
| Arcane | `arcane` | — | Spirit / Earth | Dark / Void |
| Void | `void` | — | Arcane / Celestial | Spirit / Dragon |
| Dragon | `dragon` | — | Fire / Metal / Void | Ice / Blood / Celestial |
| Celestial | `celestial` | — | Dragon / Light / Poison | Void / Arcane |

## Existing species crosswalk

Rarity compares acquisition and natural potential at the species stage. Chapter One base attributes and encounter pools are preserved. Each starter lineage begins Common. Its final evolved species is Epic. A Moonlit palette continues to be a cosmetic property of an individual.

| Species ID | Previous affinity | Current affinity | Classification | Rarity | Base total | Evolution target | Review decision |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| `emberkit` | Ember | Fire | Beast | Common | 375 | Pyrefox at 14 | Affinity identity and role retained. |
| `pyrefox` | Ember | Fire | Beast | Uncommon | 498 | Crownwyrm at 28 | Affinity identity and role retained. |
| `crownwyrm` | Ember / Gale | Fire / Wind | Dragon | Epic | 632 | — | Dragon classification reflects its body and lore. Fire/Wind remains its combat identity. |
| `mirewhelp` | Tide | Water | Aquatic | Common | 374 | Riverguard at 14 | Affinity identity and role retained. |
| `riverguard` | Tide / Stone | Water / Earth | Aquatic | Uncommon | 498 | Tidemark at 28 | Keeps Water/Earth from its river-stone plates. Gains an Ice technique. |
| `tidemark` | Tide / Stone | Water / Earth | Aquatic | Epic | 628 | — | Keeps Water/Earth and carries forward the Ice technique. |
| `briarling` | Verdant | Grass | Plant | Common | 379 | Thornback at 14 | Affinity identity and role retained. |
| `thornback` | Verdant | Grass | Plant | Uncommon | 510 | Elderbramble at 28 | Affinity identity and role retained. |
| `elderbramble` | Verdant / Umbra | Grass / Dark | Plant | Epic | 644 | — | Affinity identity and role retained. |
| `mothwisp` | Light | Light | Insect | Rare | 524 | — | Affinity identity and role retained. |
| `gravepup` | Umbra | Dark | Undead | Uncommon | 530 | — | Affinity identity and role retained. |
| `pebblet` | Stone | Earth | Construct | Uncommon | 524 | — | Affinity identity and role retained. |
| `galeskip` | Gale | Wind | Beast | Uncommon | 526 | — | Keeps Wind. Stormprong expresses the storm-hare lore in its learnset. |
| `ironnewt` | Steel | Metal | Aquatic | Uncommon | 536 | — | Affinity identity and role retained. |
| `bogwallow` | Tide / Verdant | Water / Grass | Aquatic | Rare | 532 | — | Affinity identity and role retained. |
| `hollowowl` | Umbra / Gale | Spirit / Wind | Avian | Rare | 538 | — | The hollow-hearted nocturnal hunter now uses Spirit/Wind and learns Veilstep. |
| `chapelite` | Light / Steel | Light / Metal | Construct | Rare | 548 | — | Affinity identity and role retained. |
| `rootwight` | Verdant / Umbra | Grass / Dark | Plant | Rare | 544 | — | Affinity identity and role retained. |
| `keepdrake` | Steel / Ember | Metal / Fire | Dragon | Epic | 582 | — | Dragon classification. Its iron hide and hearthfire remain Metal/Fire. |
| `sunhart` | Light / Verdant | Light / Grass | Beast | Rare | 560 | — | Affinity identity and role retained. |
| `fenwitch` | Tide / Umbra | Water / Dark | Undead | Rare | 556 | — | Keeps Water/Dark. Learned Fenwork and Rune Siphon carry Arcane effects. |
| `dewslime` | Tide | Water | Aquatic | Common | 330 | Bogslime at 12 | Affinity identity and role retained. |
| `bogslime` | Tide / Verdant | Water / Grass | Aquatic | Uncommon | 504 | — | Affinity identity and role retained. |
| `gutterrat` | Steel / Umbra | Neutral / Dark | Beast | Common | 344 | Gravegnaw at 12 | A cellar rat's bite and body are Neutral. Dark remains tied to its pact-cellar habits. |
| `gravegnaw` | Steel / Umbra | Neutral / Dark | Beast | Uncommon | 508 | — | Keeps the rat lineage’s Neutral/Dark affinities. Brass charms and Ironbite have their own Metal identity. |
| `blighted_gravepup` | Umbra / Verdant | Dark / Poison | Undead | Rare | 548 | — | Thorn-rot makes this regional variant Dark/Poison. Thornlash still uses Grass. |
| `ashforged_ironnewt` | Steel / Ember | Metal / Fire | Aquatic | Rare | 552 | — | Affinity identity and role retained. |
| `slime_king` | Tide / Light | Water / Light | Aquatic | Epic | 592 | — | Epic sighting-only story boss. Dragon and Celestial trials use separate optional pact rules. |

## Existing technique crosswalk

| Technique ID | Previous affinity | Current affinity | Review decision |
| --- | --- | --- | --- |
| `restrain` | Steel | Neutral | A measured physical strike available to bindable encounters after the Watch Lamp. |
| `nip` | Steel | Neutral | An ordinary bite. |
| `slash` | Steel | Neutral | An ordinary claw. |
| `ram` | Stone | Neutral | A shoulder charge. |
| `thornlash` | Verdant | Grass | Affinity identity retained. |
| `ironbite` | Steel | Metal | Metal jaws now penetrate 20% of the relevant defense. |
| `stonefist` | Stone | Earth | Affinity identity retained. |
| `galepeck` | Gale | Wind | Affinity identity retained. |
| `shadowclaw` | Umbra | Dark | Affinity identity retained. |
| `cinder` | Ember | Fire | Affinity identity retained. |
| `flare` | Ember | Fire | Affinity identity retained. |
| `crownfire` | Ember | Fire | Affinity identity retained. |
| `torrent` | Tide | Water | Affinity identity retained. |
| `tideburst` | Tide | Water | Affinity identity retained. |
| `deepcurrent` | Tide | Water | Affinity identity retained. |
| `rootgrasp` | Verdant | Grass | Affinity identity retained. |
| `bloom` | Verdant | Grass | Affinity identity retained. |
| `elderwrath` | Verdant | Grass | Affinity identity retained. |
| `pebble` | Stone | Earth | Affinity identity retained. |
| `quake` | Stone | Earth | Affinity identity retained. |
| `gust` | Gale | Wind | Affinity identity retained. |
| `tempest` | Gale | Wind | Affinity identity retained. |
| `gleam` | Light | Light | Affinity identity retained. |
| `hallow` | Light | Light | Light now cleanses harmful conditions from the caster on success. |
| `shade` | Umbra | Dark | Affinity identity retained. |
| `voidhowl` | Umbra | Spirit | The grave-song points to Spirit. Its name remains lore. |
| `sparksteel` | Steel | Metal | Affinity identity retained. |
| `keepfire` | Ember | Fire | Affinity identity retained. |
| `mossmend` | Verdant | Grass | Affinity identity retained. |
| `lumen` | Light | Light | Affinity identity retained. |
| `lickwounds` | Tide | Neutral | Physical tending without water magic. |
| `drowse` | Umbra | Dark | Affinity identity retained. |
| `scorch` | Ember | Fire | Affinity identity retained. |
| `soak` | Tide | Water | Affinity identity retained. |
| `wardveil` | Light | Light | Affinity identity retained. |
| `bless` | Light | Light | Affinity identity retained. |
| `howl` | Gale | Wind | Affinity identity retained. |
| `fenwork` | Umbra | Arcane | Marsh spellcraft with the established Bind effect. |
| `sunlance` | Light | Light | Affinity identity retained. |

Existing items were checked against the same inventory IDs. Salve clears harmful battle conditions. The other tonics, Etherdrop, Phoenix Ash, sigils and Quiet Bell use their established purposes and prices. Existing fixed encounters retain their IDs, flags, opponents and rewards. Their opponents use the migrated roster. The starter inspection, Maren’s post-trial advice and the Crownpool sign point to the new mechanics and routes. Legacy dialogue about Ember, the Crown and named techniques remains in lore.

## New techniques

| Technique | Affinity | MP | Power | Use |
| --- | --- | ---: | ---: | --- |
| Brace | Neutral | 0 | 0 | Guard before ordinary attacks and reduce incoming damage. |
| Stormprong | Lightning | 12 | 72 | A fork of lightning that can daze its target. |
| Rime Needle | Ice | 11 | 65 | A needle of river ice that can interrupt the next action. |
| Mire Venom | Poison | 8 | 33 | Relic silt carries a lingering toxin. |
| Marrow Claim | Blood | 10 | 65 | Restore health from a portion of the damage dealt. |
| Veilstep | Spirit | 9 | 0 | Slip between worlds to evade incoming attacks. |
| Burial Chant | Dark | 8 | 20 | A forgotten name weakens the foe’s attacks. |
| Rune Siphon | Arcane | 10 | 54 | A folded rune drains enemy mana on a hit. |
| Hollow Arc | Void | 12 | 68 | A tear in the air drains mana and can expose the target. |
| Cairn Breath | Dragon | 19 | 98 | Primordial breath punches through part of the target’s resistance. |
| Star Decree | Celestial | 23 | 105 | A falling star can leave the target exposed. |
| Star Shelter | Celestial | 13 | 0 | Astral light cleanses and empowers the companion. |

## Reactions

A valid action checks the live pre-hit condition. An eligible, successful technique resolves at most one reaction. A missed or interrupted action leaves the setup intact. Conditions use the existing single-condition slot and affected status applications use the same resistance path as other attacks. Reaction damage travels through the existing action resolution and event stream.

- **Conduct.** Lightning consumes Soak for 40% more damage and 2 turns of Daze.
- **Freeze.** Ice consumes Soak for 15% more damage and prevents attacks for up to 2 turns.
- **Ignite.** Fire consumes Bind for 25% more damage and 4 turns of Burn.
- **Shatter.** Earth breaks Freeze for 60% more damage and 2 turns of Exposed.
- **Wildfire.** Wind fans a Burn for 25% more damage and resets its duration to 4 turns.
- **Bloodrot.** Blood consumes Poison for 20% more damage and 3 turns of Curse, reducing recovery.
- **Corrosion.** Metal consumes Soak for 20% more damage and 3 turns of Exposed.
- **Eclipse.** A Light attack consumes Curse for 30% more damage.
- **Resonance.** An Arcane hit breaks Phase and deals 25% more damage.
- **Unravel.** Void removes Ward before damage and hits 25% harder.
- **Dragonflame.** Dragon stokes a Burn for 40% more damage and resets its duration to 5 turns.
- **Singularity.** A Celestial attack consumes Exposed for 80% more damage.
- **Astral Concord.** A Celestial technique converts the user's Bless into 4 turns of Ward after resolving the technique.

## Playable discoveries

- **Cairn Vault.** The southern Ashenbarrow stair leads to a fossil hearth. The Thorn Mark opens the inscription’s research and the level 21 Cairnmaw trial. Cairnmaw is Legendary, Dragon/Fire and Dragon-classified with a 750-point natural total. Cairn Breath is a costly primordial attack that bypasses part of Resistance.
- **Meridian Well.** Enter through the southeast Crownpool marker. Learn the inscription after the keeper trial and visit the basin at night. The east-bank marker advances in-game time to dusk on consent. The level 25 Vesperion is Mythic, Celestial/Void and Celestial-classified with an 851-point natural total. Hollow Arc disrupts mana and can set up Star Decree. Star Shelter offers cleansing and Bless.
- Each trial allows retreat and retry. The player may weaken and bind the creature with ordinary sigils or defeat it. Either first completion records the milestone. An already-owned species can be challenged again. The encounter grants only one pact per journey.
- The two rooms reuse the existing world renderer, scene loading and exit warp rules. New creature sprites and landmarks have separate provenance records in [ASSET_PROVENANCE.md](../ASSET_PROVENANCE.md). Start-area routes are unchanged.

## Companion development and settlement

- Natural stats start from base plus IV for each attribute. Health uses `floor((base + IV) × 2 × level / 50) + level + 10`. Mana divides by 55 and adds 8. Other attributes divide by 50 and add 5. Temperament applies its 1.12× and 0.9× multipliers with flooring, followed by morphology. The game then floors the natural total times its lineage multiplier, adds one point per four individual training marks, and adds the selected Ascension attributes.
- The command checks interruption and eligibility, then accuracy with the Luck, bond, technique and Phase terms. An attack selects Attack and Defense or Magic and Resistance. Penetration adjusts the defending attribute before the level and technique power formula. The engine then applies same-affinity power, matchup, critical result and variance. Active conditions adjust the result, followed by mastery, Ascension and the reaction multiplier. Landed standard attacks deal at least one damage to a living target. Restrain preserves the target's last Health point.
- An eligible reaction is chosen from the live pre-hit condition. Unravel and Singularity ignore the condition they consume during damage calculation. The later event applies the resulting damage, mana drain, life steal and any allowed replacement. Replacement conditions use the existing lineage-scoped duration or immunity. Accuracy and critical chances are finite probabilities, and actual combat amounts fit a safe integer.
- Training marks from appropriate combat actions and attribute practice add one point per four marks. Targeted practice costs 45 Crowns. The conventional level cap remains 40, with earned training, affinity mastery, technique proficiency and bond continuing afterward.
- Ascension is a permanent choice after the Thorn Mark, level 15, 40 bond and 12 settled deeds. Vanguard develops Attack, Speed and Luck with stronger physical techniques. Bulwark develops Health, Defense and Resistance with reduced incoming technique damage. Luminary develops Mana, Magic and Resistance with improved healing. The same UID, species, name, affinity, traits, techniques and evolution history continue after Ascension.
- Affinity Chronicle tracks uses, settled victories and research. Mastery gives +1% per 25 uses, 10 qualifying victories and 4 research actions, plus milestone effects. Lineage and individual benefits remain distinct. Rarity and classification counters record sightings, defeats and bindings. Reactions, discoveries, first-pact victories and Ascension award their own committed progress. Earned benefits remain active with any displayed title.
- Save v7 preserves prior companion, progression and title records and archives original bytes for rollback. The original companion is identified in earlier saves from a pending naming offer or one unambiguous owned member of the chosen starter lineage. Ambiguous journeys keep their companions and earned progress. First-pact victories begin when the original UID can be established from the save.

- The browser update test reproduced a new worker stuck in the installed waiting state. In that state the old tab receives no controller change, so its save veto never runs. The worker now awaits its activation request in the install event. The page also addresses the worker that emitted the installed state when it requests activation. Three repeated Chromium runs observed activation, a visible save warning under quota failure, the original durable bytes, and one reload after storage recovered.

## Continuation

The chapter remains playable through the existing evolution lines. Branching evolutions need original form art, a graph that handles multiple destinations, spoiler-aware selection, and migration tests for historical linear saves. This campaign preserves the established paths and gives individual specialization to Ascension.

Future maps should build from the two sanctuary checks. An expedition needs authored connective rooms, deterministic reachable routes, explicit retreat recovery and an offline path. Seasonal settlements, deeper lodge growth, relic loadouts and additional legacy/challenge variants need their own playable loops and saves. Sound, Time, Space, Crystal and Dream remain candidates only if one fills a mechanical gap.

Replayable balance trials and fixture assumptions are recorded in [ELEMENTAL_BALANCE.md](ELEMENTAL_BALANCE.md). The [candidate pull request](https://github.com/gthgomez/reliquary/pull/75) tracks hosted checks, exact commits and review evidence.
