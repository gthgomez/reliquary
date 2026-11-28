# Battle, growth and evolution

## Combat and rewards

The skill resolver still consumes the battle RNG in its existing order. It supplies
the damage actually dealt, the healing applied and the elemental multiplier.
The engine writes typed encounter, turn, action, status, switch, binding,
defeat and settlement results. Action and target snapshots include their UID,
side, species and nickname at the time of the event. Battle History displays
the resulting ordered lines. The current battle message and floating values
use the resolved results as well.

Normal, Fast and Instant change cosmetic delays and effects. Audio has an
independent random stream. It no longer advances the stream used for damage,
binding or encounters. The pace setting is local to the browser and independent
of game save export.

On entry the game writes the pre-battle checkpoint, including the encounter
sighting. It retains HP, Mana, inventory and other resources from before the
first turn. Reloading before settlement resumes that field position with those
resources. EXP shares are allocated at each knockout from the living active
companion and participating reserves, then held until the overall victory.
Fleeing and defeat discard those allocations. Binding uses its existing
half-yield calculation and settles before the successful sigil animation ends.

Victory or binding writes the updated journey and a reward receipt together
through the existing save writer. This includes earned currency, items, actual
per-companion EXP and unlocks. Continue clears the receipt. A reload can replay a
saved receipt without paying it again. A failed write keeps the in-memory
progress, shows a failure state and provides Retry Save. Closing the page while
that write is still failing can return to the last durable checkpoint. Defeat
and escape retain their existing recovery and resource rules.

## Ordinary growth and the skill library

EXP carries through thresholds to level 40. Excess at the cap is discarded.
Each crossed level records the original species, threshold consumed and all
eight calculated attribute values before and after the level increase. HP and
Mana follow their maximum changes, preserving the existing resource deficit
within the new bounds. Fainted companions remain at zero HP. Training grants
the same 80 EXP for 45 Crowns through the same progression function.

New creatures learn their current species' natural moves through their starting
level. During regular growth they learn moves scheduled at each crossed level.
Up to four skills are equipped. A newly learned skill can fill an empty slot.
The library retains skills when slots are full or equipment changes.
Disregarding the optional equip prompt leaves the skill in the library.

Version 5 migrates historical versions 1–4. The library starts with the
equipped and pending skills actually recorded in those saves. Older absent or
previously discarded skill history stays unknown. Starting and evolution
learnset grants are current gameplay rules. An older build treats version 5 as
a forward save and exposes the existing exact-byte export and archival paths.

## The Pact Deepens

Readiness follows the saved species and current level. A player can defer,
continue leveling and initiate either stage of an eligible chain from Party
or Storage. The accepted ceremony stores the starting creature and target.
When the player reaches or skips the reveal, the engine validates the current
creature and commits one stage. It stores the result, discovery and any
milestone reward in the same write. On reload an accepted ceremony can resume
and an applied ceremony displays its existing result. Continuing from the
result clears that presentation.

Evolution compares the two species at the same actual level with the same
individual values, temperament and morphology. It preserves UID, party
position, EXP and skills. The new species grants its natural moves through the
actual level, including skills from levels crossed while the player deferred.
Known moves stay deduplicated. Explicit nicknames stay intact, including a
nickname identical to the species name. New automatic names follow the new
species. Where an older save lacks name provenance, its stored nickname is
preserved. The reveal names both species independently of that nickname.

## Qualification and balance

`tests/browser/progression-campaign.mjs` walks into real wild encounters on
the probe-free build from an imported v4 progression fixture. It verifies
settlement, simple and threshold-crossing rewards, reload, deferral, reveal,
Reliquary navigation and a Shadowclaw attack in the next battle. Its offline
mode repeats the journey with the complete pack installed, sound muted and
reduced motion. The unit fixture separately pins the reported 293 → 337 → 370
→ 390 → level 12 with 38 EXP scenario.

`scripts/balance-eval.mjs` drives the production engine's battle commands and
uses the production encounter table selection, modifiers and settlement.
The current level-11 Briarling pilot earned 34.03 EXP per encounter in Briar
Road and 122.86 in Wildwood across 36 sampled encounters each. The Wildwood
seed produced the same 4,423 EXP, 32 wins and 124 turns at every pace. The
engine spent 40.624 seconds in combat presentation at Normal, 19.072 at Fast
and zero at Instant. Those figures exclude decision time, walking, travel to
services and real player recovery time. The two bounded scaling
counterfactuals reduced safe training further in this sample. The existing
reward formula stays in place.

The art source, generation procedure and runtime hashes are recorded in
[Asset provenance](ASSET_PROVENANCE.md).

`tests/browser/save-v5-transition.mjs` exercises the same origin with the
preceding and candidate revision-5 artifacts. It creates a v4 save from
normal inputs, upgrades it to v5, verifies the exact export and archive
during rollback, and imports the preserved v5 record after roll-forward.

The probe-free starter journeys in `tests/browser/natural-starter-progression.mjs`
begin with fresh saves, use the visible pact and movement controls, then verify
a real wild victory and save/reload. The first encounter draw is pinned for
repeatability. Emberkit and Mirewhelp fought Gutterrat and earned 33 EXP each.
Briarling fought Dewslime and earned 20 EXP.
