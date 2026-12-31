# The First Promise

Rowan hears a five-note idea in Elderhall. In Binding Grove a second instrument finishes the phrase. Halfway through Cael’s march, the harp brings that moment back. The same promise connects the first companion to the first trial.

| Listen | Where it plays | Loop | Meter and tempo |
| --- | --- | ---: | --- |
| [Light in the Window](../public/game/music/elderhall.mp3) | Rowan’s cottage, settlements and camp | 1:09 | 3/4 · 84 BPM |
| [Where the Oak Listens](../public/game/music/grove.mp3) | Binding Grove, Crownpool and sanctuaries | 1:20 | 3/4 · 72 BPM |
| [Briar on My Boots](../public/game/music/road.mp3) | Briar Road, Wildwood, Mirefen and Westroad | 1:09 | 4/4 · 112 BPM |
| [Teeth in the Clover](../public/game/music/wild.mp3) | Wild encounters | 0:53 | 4/4 · 144 BPM |
| [A Bell Beneath the Ash](../public/game/music/depths.mp3) | Ashenbarrow, the cellar, vaults and ruins | 1:16 | 4/4 · 76 BPM |
| [The Thorn Mark](../public/game/music/warden.mp3) | Trials, wardens and fixed encounters | 1:00 | 4/4 · 128 BPM |

## Composition

These original instrumentals were written for Reliquary with Motif Atlas at revision `6e934d0`. The seed phrase is D–A–G–E–F♯. Three passes took each cue from a sketch through an arranged version to a revised performance. The final mixes use the engine’s synthesized stems, with stereo placement, room sound, EQ and level adjustments after rendering. No outside recordings or music services are required at runtime.

Early battle sketches leaned on the same brass and snare. Wild encounters now use short flute and reed figures over hand drums. Cael’s march accents groups of three, three and two. Listen at 0:30 when the march gives way to the pact theme and at 0:45 when the drums return.

## In the game

The [scene map](../src/game/game-score.ts) selects a loop when the game commits a move, loads a save or changes battle state. Walking between rooms that share a theme keeps the phrase intact. A different theme fades in as the previous source fades out over 600 ms. Field music resumes from its interrupted position within the session. Battles start at the opening each time.

The Old Road title remains opt-in. Gameplay uses the existing mute preference and pauses when the tab is hidden. The six stereo MP3 files add 5.69 MB to the offline package. Web Audio decodes the selected track on demand. No save format changes are needed.

## Review locally

Use Node 24, run `npm ci` and select a supported Chromium installation with `RELIQUARY_QA_CHROMIUM` if needed.

```sh
npm test
node scripts/build-web.mjs --candidate
node scripts/assert-production-web-shell.mjs
npm run verify:pwa
npm run verify:web:runtime
node tests/browser/old-road.mjs
```

The offline check decodes both channels and checks each loop against its bar count and tempo. For a listening check, start at the cottage, walk into the Grove, then flee a wild battle on Briar Road. The road tune should continue from where it left off. Mute, reload and continue to check the saved preference. The [release process](ELDERHALL_CANDIDATE.md) still requires approval of the exact production build.
