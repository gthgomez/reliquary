# Bramble

Bramble is an upbeat young anthropomorphic beaver who wears a curved forest-green hat with a folded brim, brown band and a golden-green oak leaf. He wants to gather Hollowmere's travelling music and voices into a songbook, so small pieces of home can travel with anyone who leaves. His tail keeps time when he is excited; he listens closely and notices the quieter parts of a story, too. Bramble has no battle, item, or stat reward.

## Visual continuity

The owner-approved concept attached to the canonical artwork recovery campaign defines the character. Bramble has full warm-brown cheeks, a split cream muzzle above two adjoining incisors, a rounded belly, low paws and a broad crosshatched tail. His tall cap curls over its dimensional brim. The three-quarter dancing silhouette should read with his paws raised or turned to either side. The dialogue bust emphasizes the lifted greeting paw and the smile. Keep the same relative landmarks in every expression.

The raster source set supports the turnaround, expression variants and dance poses. The 48 × 44 runtime cell gives the cap and tail room around a fixed foot pivot. Independent visual assessment and owner review use the original attachment and actual in-game captures. [Reference sheet](../../assets/bramble/bramble-reference-sheet.png) · [Raster masters and provenance](../../assets/bramble/source/README.md)

## Five scenes

Act I begins beside the Quiet Lantern with Bramble listening to its sign squeak. His opening is, “The road is long, friend.” He taps the sound into the first page of his imagined book. If the player returns during the early window, he recognizes them and remembers the sign's tune. Both versions offer an optional, repeatable dance; its steps differ from the ambient dance on this placement.

Act II acknowledges the player's first pact and includes a traveler's rumor that rain makes Briar Road ring like a drum. If the player missed Act I, Bramble introduces himself here. If they met by the Quiet Lantern, he says “We met by the Quiet Lantern” and remembers the visit. A later repeat has a shorter verse. The optional dance remains available, with steps different from the ambient dance for this placement. This scene follows `starter` and does not branch on trial state.

Act III responds to the Thorn Mark and a keep guard humming the victory tune. If Bramble has not met the player, he introduces himself and sets `bramble_met` when the conversation finishes; otherwise, he greets a returning friend. While Bramble remains in the square, he has a short repeat scene. The first completion triggers a celebration flourish.

Act IV is a quieter inn scene about footsteps, shared tables, and the silence that lets a tired friend rest. Bramble remembers an old reed-cutter's work song that his aunt hummed while mending his coat; he has forgotten most of the words, but remembers the held note. A repeat has a separate short reflection.

Act V returns to the Quiet Lantern for the finished refrain. If the player has not kept the Chronicle page, the completed refrain has different text on a later visit and the page remains available. The confirmation page offers the page as a prospective gift; choosing to keep it writes it to the Chronicle. On the next visit, Bramble confirms that the page is safe there.

## Appearance and state

`src/game/world/bramble.ts` owns the five declarative placements and dialogue. Act I appears in Elderhall at `(14, 6)`, beside the Quiet Lantern steps, before the first pact. Act II appears on the Briar Road shoulder at `(12, 14)` after `starter` and before `trial`, visible from the main route without occupying it or overlapping habitat sites. Both scenes introduce Bramble naturally if earlier meetings were missed.

Acts III through V take place after `ending_seen`: Act III in Thornkeep's square, Act IV in Thornkeep Inn after Act III, and Act V back by the Quiet Lantern after Act IV. Acts I and II remain available during their respective story windows. Acts III and IV stay in place after their dialogue until the player leaves that map; `brambleDepartureFlag` returns `bramble_left_keep` or `bramble_left_inn` on the transition. `bramble_met` records the relationship but does not gate the next act. `bramble_complete` is set only after Act V finishes, and Act V remains available for later visits.

The final conversation offers an optional Chronicle note, `bramble_songbook`, titled **A Song Kept Safe**, at `elderhall`. Choosing it sets `bramble_memory_saved`; declining leaves it available to offer again. The exported `BRAMBLE_MEMORIES` definition includes the map ID for the standard `discovery:elderhall:bramble_songbook` Chronicle event.

The Elderhall placement is approached from the south at `(14, 7)` in both world revisions. Tallow remains at `(18, 12)` on the east verge at night. Bramble's rumor is local color and does not introduce a new destination or unlock a route.

## Future encounters and relationships

Possible later writing could connect Bramble with Innmother Cald's travelers, the Reed-cutter's work songs, or Tallow's watch by the east verge. A future story might also give Bramble a new songbook page to share. These are writing possibilities only: no extra encounters, relationship system, unlocks, or routes are implemented here.
