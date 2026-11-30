# Reliquary — The Lantern & Creature Codex Design Contract

Owner direction recorded 30 November 2026.

## Exploration and the Lantern

Immersive exploration shows Hollowmere, the player, movement, the active
interaction and one Menu button. Arrival titles stay temporary. Keep
Compact and Classic preferences, including their original controller and
information choices. The Lantern shares the existing Menu action and focus
contract. Its 44 × 44 CSS pixel target uses an original faceted bronze
lantern with an amber flame and an open handle. The source raster is
24 × 28 pixels and ships with the game. The faceted concept held the handle,
light and frame apart more clearly at game size than the cage and hooded
silhouettes. It needs no idle animation and uses a reduced-motion-safe
state transition.

## Main menu

The header shows place, time, crowns and the lead companion. The first
destinations are Party, Pack, Reliquary and Chronicle. The current objective
remains available in the menu and through the existing tracked-objective
action. Journey tools contain Storage, Settings, Save, Export, Import and
Sound. Close resumes gameplay. Use real engine actions and let the keyboard
selection follow their displayed order. The fixed Back or Close is reachable
whenever the dialog owns input. Visible labels and safe gameplay actions
must fit short landscape and enlarged text.

## Collection and discovery

Normal entry opens the collection without a selected record. Known entries
show their collection number, portrait, identity, affinity and discovery
state. The scrollable list adapts to the available width. Use generic sealed
entries for unknown pact species and omit unknown exceptional entries.
Calculate progress from the established pact roster and caught records.
Discovered includes bound and sighted pact species. Exceptional records
follow their existing unlock rules and live outside the pact denominator.

Search matches names the player knows. Discovery, affinity, natural rarity,
evolution and classification filters and number/name sorts use only permitted
data. Sealed slots never expose species identity, art URLs, statistics or
attribute order. An attribute filter or search removes all sealed slots
uniformly. Do not derive filter choices from undisclosed species.

## Field records and lineage

A deliberate selection opens a field record in the same dialog. Party and
Storage can directly open a species record and return to the original
individual. Browsing Back restores the original selected row, scroll
position and search/filter/sort choices. Focus alone never opens an entry.
Escape follows the same Back action as the visible control. World movement
and actions remain suspended while the menu owns input.

Keep the full illustration, known affinities and identity together. Use
engine data for species base attributes, combat matchups, natural learnsets,
physical profile, observed habitats, records and lineage effects. Sightings
retain their permitted identification and field records. Bindable species
unlock the complete record through a pact. Use observed world evidence for
habitat and time details. Companion development, individual equipped
techniques and Ascension belong to companion management.

Known evolution stages open their own record. Identify the current species
and show requirements only when the necessary stages are known. Sealed
stages use generic art and labels. Allow lineage to wrap or stack vertically
at smaller widths. Preserve single-stage, regional and exceptional
identities and keep Ascension separate from natural evolution.

## Visual and engineering standards

Use original Reliquary artwork with restrained antique-gold lettering,
forest surfaces and stronger illuminated panels for species records.
Give collection tiles stable lazy-loaded portrait dimensions. Keep a
single main scroll surface and provide visible keyboard focus, accessible
labels and adequate touch targets. Check 200% text, reduced motion, portrait
and short landscape. Use actual browser input and verify resulting engine
state. Measure startup, navigation and offline package size with an exact
before-and-after artifact. Preserve offline integrity, save migration and
the owner-approved production digest gate.

The [Pokédex help guide][pokedex] informs the browse-to-record flow and gated
search. [Monster Sanctuary][sanctuary] illustrates independent monster
indexing and evolution rules. [The Northumberland Bestiary][getty] informs
portrait-led entries and restrained illumination. These sources are design
references. All shipped artwork and interface treatments are Reliquary's.

## Review foundation

The review foundation is Living Wilds #78 at
`8cda7a3055f7aca3560a7afeaac8eac2eea1a7dd`. It follows #77 at
`bf108b315458d404a9add7962a879f4d083b1314`, which contains the exact heads
of #72, #74, #75 and #76. Both proposed merge trees match their reviewed head
trees and both hosted source runs passed five jobs. Main and READY production
remain at `5c895f0ce1ad77fd688bca90f7895be3125c1eb9`. Production promotion
requires owner approval of the exact new runtime artifact.

[pokedex]: https://niantic.helpshift.com/hc/en/6-pokemon-go/faq/124-viewing-the-pokedex/
[sanctuary]: https://monstersanctuary.wiki.gg/wiki/Monsters
[getty]: https://www.getty.edu/art/collection/object/109AX3
