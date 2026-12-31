# Reliquary

Reliquary is a medieval-fantasy monster-binding RPG set in Hollowmere. As a
new Pactwarden, bind wild creatures, walk the old roads, and carry the cracked
Crown of Binding's promise forward.

The current prototype includes Elderhall, Binding Grove, Briar Road, Wildwood,
Mirefen, Ashenbarrow, Thornkeep, creature progression/evolution, elemental
battles, binding, party and box storage, items, shops, NPC dialogue, saves, and
keyboard/touch controls.

Rowan uses the Study 13 walk, run, idle and reach animations. Elder Maren and Warden Cael turn to greet Rowan. The [character workflow](docs/CHARACTER_WORKFLOW.md) explains how to test each character, portrait and fallback.

**Status:** playable prototype · ongoing HD-2D art and animation development.

**[Play the current public build](https://reliquary-dusky.vercel.app/)** · [Art development gallery](docs/showcase/ART_DEVELOPMENT.md) · [Creature bestiary showcase](docs/showcase/CREATURES.md)

[Listen to The First Promise](docs/SOUNDTRACK.md) · Six original Motif Atlas themes for the journey from Elderhall to Cael’s trial.

## Explore Hollowmere

![Elderhall at daylight, actual game renderer with painted timber buildings and cobbled streets](docs/showcase/art-2026-12/elderhall-desktop.webp)

| Binding Grove | Crownpool |
| --- | --- |
| ![The ancient oak and first companion circle](docs/showcase/art-2026-12/grove-desktop.webp) | ![Water, stonework and the Crownpool shrine](docs/showcase/art-2026-12/crownpool-desktop.webp) |

Captured on December 24 from the local web review build of [`6b4e2bab`](https://github.com/gthgomez/reliquary/commit/6b4e2bab478be761be730ad4f2511fc194227e9b) using the actual game renderer, prepared map saves and ordinary movement. These are screenshots, not concept art.

## In development: the next visual chapter

### Rowan — from painted sprite to dimensional character

![Rowan standing study 11: painted reference A, previous sculpt G and new candidate H in four views](docs/showcase/art-2026-12/rowan-study-11.png)

The image above shows Study 11. The playable Rowan comes from Study 13. Its four directions preserve G's face and use A as the reference for the open cloak and gold trim. The game draws the finished sprites at 27 × 40 pixels and keeps the earlier gait available if the new sheet cannot load.

### Atmosphere and combat effects

| Original evening | Focused moonlight candidate |
| --- | --- |
| ![Binding Grove, original at 19:00](docs/showcase/art-2026-12/grove-night-base.webp) | ![Binding Grove, focused moonlight at 19:00](docs/showcase/art-2026-12/grove-night-candidate.webp) |

![Rootgrasp impact comparison: original effect and a grounded root retake](docs/showcase/art-2026-12/rootgrasp-impact.jpg)

The rendering candidates preserve the painted environment and combat rules while concentrating light on the ritual clearing and making Rootgrasp's impact more legible. The [art development gallery](docs/showcase/ART_DEVELOPMENT.md) separates actual gameplay, isolated studies, verification and release status.

## Watch a Pactwarden's first journey

[![Real gameplay: the opening journey, a first pact and a wild battle](docs/showcase/preview.gif)](docs/showcase/gameplay.mp4)

**[Watch the full gameplay recording](docs/showcase/gameplay.mp4)** ·
[Capture details and reproduction](docs/showcase/README.md) ·
[Meet the creatures (21 of 28 profiled)](docs/showcase/CREATURES.md)

Actual local browser gameplay operated by AI through keyboard and on-screen
buttons, starting from a fresh game. The silent recording follows Rowan out of
Elderhall, into Binding Grove for a first pact, then onto Briar Road for a wild
battle and binding attempt. The wild binding fails in this take; the starter
pact succeeds. The preview above is an excerpt of that recording.

| Explore Elderhall | Choose your first pact |
| --- | --- |
| ![Gameplay screenshot of Elderhall exploration](docs/showcase/exploration.png) | ![Gameplay screenshot of starter creatures in Binding Grove](docs/showcase/starters.png) |
| **Face a wild creature** | **Keep your party** |
| ![Gameplay screenshot of a wild battle](docs/showcase/battle.png) | ![Gameplay screenshot of the party menu](docs/showcase/party.png) |

## Meet your first companions

These are **creature artwork from the game's existing runtime assets**, separate
from the gameplay screenshots above.

<table>
<tr>
<td align="center"><img src="public/game/sprites/emberkit.png" alt="Emberkit creature artwork" width="104"><br><strong>Emberkit</strong><br>Fox-drake<br>Ember</td>
<td align="center"><img src="public/game/sprites/mirewhelp.png" alt="Mirewhelp creature artwork" width="104"><br><strong>Mirewhelp</strong><br>River-newt<br>Tide</td>
<td align="center"><img src="public/game/sprites/briarling.png" alt="Briarling creature artwork" width="104"><br><strong>Briarling</strong><br>Thorn-sprite<br>Verdant</td>
</tr>
</table>

[Browse all 21 creatures, their elements and lore →](docs/showcase/CREATURES.md)

**Current limits:** this is an active prototype. The video demonstrates an
opening session at an earlier revision, not a complete playthrough or every evolution. See the current public build above. Gameplay uses local browser saves. Existing art
source/authorship records remain unresolved; see [asset provenance](docs/ASSET_PROVENANCE.md).

## Playing and saving

Use the arrow keys or WASD to walk. Press Z or Enter to interact, X or Escape
to go back, and M to open the Lantern menu. On touch screens, use the direction
pad and the A and B buttons. In dialogue, use the displayed action to advance
or confirm. Back returns to the preceding page and Cancel leaves an offer
without accepting it. Open the Objective button for directions from your
current location.

Progress is saved in this browser. The game saves as you explore, and Save in
the Lantern menu writes a checkpoint on demand. Reopening during a battle
resumes from the pre-battle checkpoint. Use Export to keep a copy or move it to
another device, then use Import there. If the title identifies a save from a
newer version, export it and import the file in the version that created it.

On Android Chrome, open the browser menu and choose Install app or Add to Home
screen when available. Open the game online first. Check for “Available
offline” in the Lantern menu before disconnecting. Browser storage holds both
the offline game and local saves. Export a copy before clearing site data or
moving to a preview at a different address.

## Development

For project intent or handoff context, look up `reliquary` in the Engineering
Knowledge System Project Registry and open its Start Here record when you have
owner-authorized access, or use owner-provided portable context. Continue with
repository guidance when neither is available. Verify current status against
source and verification evidence.
Return material findings and their evidence as a proposed handoff.

When changing the exploration UI, preserve the single Lantern and its existing
Menu action. Open the Reliquary to an unselected collection, keep sealed entries
generic and restore search, filters, scroll and focus after a record closes.
Party and Storage links may open a specific record and return to the individual.
See the [Lantern and Creature Codex design contract](docs/implementation/LANTERN_CREATURE_CODEX.md)
and [canonical project record](https://docs.google.com/document/d/1GN66WZW3ogbddUqKka7VDCafsrxvzjrDEEr8AnFW_U0/edit).

Requires Node.js 24 and npm 11 (see [.nvmrc](.nvmrc)).

```bash
npm ci
npm run dev
```

The committed npm configuration supplies the peer dependency mode required by
the lockfile.

Open http://localhost:8080/ in a browser. WASD or the on-screen pad walks; Z / A
confirms and speaks; X / B cancels; M opens the menu.

Verification commands:

```bash
npm run typecheck
npm run lint
npm test
npm run validate:content
npm run build
```

`npm run build` compiles only. `npm run deploy` is the explicit deployment
orchestration command when a configured deployment database needs migrations.
No production database is required for local tests or builds.

See [publishing from main](docs/POSE_CLEARANCE.md#publish-from-main) for the public game, release checks and rollback.

For local review of changed game code, run
`node scripts/build-web.mjs --candidate && node scripts/assert-production-web-shell.mjs`.

For the static PWA, `npm run build:web` creates the deployment artifact and
checks that browser-test mutators are absent. Browser verification is separate:
run `npx playwright install --with-deps chromium`, then `npm run verify:web:runtime`
on the production artifact before `npm run test:browser -- --suite=all` rebuilds
with test probes. CI requires both checks on Linux and Windows.

Copyright © 2026 Jonathan Gomez Aguilar. All rights reserved. This is public source
visibility, not an open-source license. GitHub's Terms necessarily provide
limited platform rights for accessing and using GitHub repository features;
outside those limited rights, no general right is granted to copy, modify,
distribute, commercialize, create derivative products from, or otherwise use
Reliquary. See [LICENSE](LICENSE).

## Contribution policy

For game interface work, read the [immersive exploration contract](docs/implementation/IMMERSIVE_EXPLORATION.md). Keep the default playfield free of permanent informational cards. Use the current engine state for prompts and preserve save recovery, keyboard, touch and enlarged-text behavior.


Outside contributions are not currently accepted as a license or permission to
use the game. Please do not open a pull request expecting rights to reuse the
code, art, lore, names, or creatures. Contact the copyright owner for a
separate written agreement.

## Project notes

- [Architecture](docs/ARCHITECTURE.md)
- [Content system](docs/CONTENT_SYSTEM.md)
- [Asset provenance](docs/ASSET_PROVENANCE.md)
- [Hollowmere visual bible](docs/design/VISUAL_BIBLE.md)
- [Hollowmere scene, sprite and encounter review](docs/SCENE_ART.md)
- [Reproduce art studies, compare builds and test offline recovery](docs/ART_WORKFLOW_QUALIFICATION.md)
- [AGES creature and effect preview](docs/AGES_PREVIEW.md)
- [Publication and removal status](docs/security/publication-status.md)
- [Security and public-repository notes](docs/SECURITY.md)
- [Brand-risk note](docs/BRAND_RISK.md)
