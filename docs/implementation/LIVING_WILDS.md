# Hollowmere — The Living Wilds

This review campaign extends the combined Hollowmere Ascendant, Elemental Ascension
and Immersive Exploration stack. The [canonical engineering record][brain] tracks
exact candidate identities, release status, evidence and open findings.

## Briar Road fieldwork

After the first pact, the Wayfarer offers a survey of the road's stone seep by
day and cedar perch after dusk. The routes to both sites are open to every
starter. The journey clock advances with committed gameplay. The Quiet Lantern
can bring the player to dusk, and cottage rest brings them to dawn.

Approaching wildlife reveals its contextual action. Confirming an observation
adds the species and its habitat to the Reliquary and records the first
discovery in the Chronicle. At a first observation, the first healthy party
member with a matching Tide or Gale affinity earns two bond marks. Other
companions can complete either observation. Observations preserve the existing
wild encounter tables and use the same species identities as battles.

Each accepted survey needs fresh notes from both sites. Handing them in awards
18 crowns and a Field Tonic and files one Chronicle contract receipt. The
receipt, inventory and active objectives are committed through the same save
operation. The first hand-in earns the Briar Road Naturalist title. Later
surveys can earn the same practical reward with fresh fieldwork. Prior
discoveries and titles carry forward as Chronicle history. Active assignments
stay with their own journey. The cottage ledger shows filed surveys and
outstanding notes.

## Terrain

Crownpool has shallows, reed beds, a worn shrine approach and a dry shelf over
the old drainage works. Briar Road has a worn forest track, cart ruts, exposed
roots and damp stones around the survey sites. The original ground paintings
are lazily loaded scene decorations. Traverse and encounter rules remain in
the existing tile data. See [asset provenance][art] for source and reproduction.

## Reedcrypt and exploration controls

Crownpool's southwest drainage hatch leads to the Reedcrypt. Both rooms and
their exits are authored. The bypass puzzle, local habitat, reward settlement,
retreat rules and the version 8 save boundary are recorded in the [Reedcrypt
implementation notes][reedcrypt].

Default short-landscape exploration uses narrower asymmetric control rails.
At wider landscape sizes, it also draws more horizontal world columns.
Controls keep their hit area, and the canvas keeps the same geometry when
the contextual action changes. The Classic controller retains its original
rails. Portrait controls retain their previous geometry.

## Verification entry points

Run these browser checks against a probe-free review artifact.

```sh
node scripts/build-web.mjs --candidate
node scripts/assert-production-web-shell.mjs
npm run verify:web:runtime
node tests/browser/briar-survey.mjs
node tests/browser/living-wilds-world.mjs
node tests/browser/reedcrypt.mjs
node tests/browser/contextual-input.mjs
```

The fieldwork journey starts at the Wayfarer with a prepared clock and existing
Mirewhelp pact. It then uses actual exploration input, passage of journey time,
dialogue, a touch observation, Chronicle inspection and reload. The visual
matrix uses matched location fixtures at the same camera coordinates and
separately checks movement and collision. Fresh start-to-boss evidence is
provided by the Chapter One journeys and starter coverage.

[brain]: https://docs.google.com/document/d/1EfOw3sUGGZKKJbOvh-KGAL_pjQJZYAF-2HnNsRxFKos/edit
[art]: ../ASSET_PROVENANCE.md
[reedcrypt]: REEDCRYPT.md
