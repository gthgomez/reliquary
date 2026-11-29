# Reedcrypt

The drainage hatch on Crownpool's southwest bank leads to a two-room side expedition. The hatch leaves the old approach walkable, including tiles used by existing saves. The Intake has a marked bypass wheel and a clue explaining the channel. Defeating the Slime King releases the pressure holding the wheel. Opening the bypass records a Chronicle discovery and lets the player enter the Reservoir. Walking out requires neither the switch nor a cleared fight.

A dry route leads through the Reservoir. The eastern seep is a separate encounter habitat for Bogslime, Bogwallow and Fenwitch, so players can decide whether to explore it. The watch basin calls a level-15 Bogslime and a level-17 Fenwitch in an optional encounter. A win pays 42 Crowns and a Greater Tonic. The first win also settles a Relic Sigil and a quest completion. The watch can be retried after retreat or defeat. An ordinary defeat returns the party to Elderhall under the existing recovery rules.

The engine records the bypass discovery and saves the gate state together. The Chronicle's Keeper of the Deep Channel title follows that discovery. The battle reuses fixed-encounter settlement and its saved reward receipt. Returning to a saved battle reward, rereading the stone or reentering a room leaves earlier rewards intact.

The four original landmark sprites total 2,531 bytes. The maps reuse the original chapter-route terrain atlas. [Asset provenance](../ASSET_PROVENANCE.md)

## Qualification

The reachability tests check both room entrances, the safe approach and exits, the story gate and the first/repeat reward definitions. The browser journey uses a prepared post-boss save and the ordinary touch and keyboard controls. Its separate pre-boss fixture checks the wheel stays locked. The journey verifies the clue, one Chronicle record, a first and repeat win, reward-receipt reload, the wild habitat, and return to Crownpool from a reopened offline game.

`node --test src/game/world/reedcrypt.test.ts`

`node tests/browser/reedcrypt.mjs` against the probe-free review build. Set `RELIQUARY_REEDCRYPT_BASELINE` to a previous review artifact to capture the paired Crownpool approach.

## Save compatibility

Versions 7 and 8 share the same save fields and world revision. Version 8 identifies records the previous build cannot resume once a journey enters the new maps. The existing forward-save export keeps those exact bytes available during rollback. The same-origin browser check creates and saves its starting record on the v7 build, upgrades it, enters the Intake, exports the newer record from v7 and reopens the same map after rolling forward. The existing v5 and v6 paths each repeat their earlier upgrade and export checks against v8.
