# Briar Road battle direction

[The 3D duel](BRIAR_DUEL.md) replaces Emberkit and Gutterrat's four-pose sheets with weighted, animated meshes when the optional rigs load. The painted sheets remain the fallback. The camera table below still sets the marks for all actors.

This is the illustrated battle presentation for the revision 5 review build. The battle session still owns outcomes, HP, inventory, turn order, EXP, observations and saves. The presentation controller marks announce, release, contact and recovery. Canvas and the DOM read the same state. Actions continue to resolve through the normal controls, including skip, fast, instant, reduced motion and forced switches.

## What to play

Walk from Elderhall through the Grove with Emberkit, then encounter a Gutterrat on Briar Road. Check the foreground silhouette, enemy intent and visible feet. Choose Skills and Cinder. The view cuts from the mouth to a side view at 240 ms and to the target on a damaging contact at 500 ms. The spell ends at 840 ms at normal pace. Nip crosses the actual space between the two visible bodies. On a miss, the attacker stops short. A binding attempt shows Rowan, a line from the open hand and the earned pulses. Success and failure diverge at the resolution marker. Repeat with Mirewhelp and Briarling. Compare Torrent's water to the grounded path, thorns and optional condition indicator for Rootgrasp.

At Thornkeep, the Warden stands on the dais, commands from behind the fighters and sends Ironnewt, Chapelite and Keepdrake. Check an ally knockout followed by a forced replacement, a win and rewards after reopening. In a losing encounter, check the wake options and verify the trial is still available.

## Files and limits

- `battle-director.ts` fits five shots to the live status and menu rectangles. `battle-art.ts` owns actor scale, orientation, cropped alpha bounds and per-pose attachment points. `cinematic-stage.ts` composes their output, arena and people. `cinematic-effects.ts` reads the authoritative markers, including rounded fast timings.
- The camera table in `cine-rig.generated.ts` is produced by `blender -b --factory-startup --python-exit-code 1 -P tools/art-lab/cine-rig.py`. The optional argument after `--` saves an editable rig. The cameras project an authored lunge and foot marks from a 3D layout. The game draws the result in 2D with no Blender dependency.
- The eleven WebPs in `public/game/cinema` are original review assets for this project. Three paintings, seven four-pose creature sheets and one cast sheet were illustrated with OpenAI image generation from Reliquary designs. External footage informs direction and timing only. No footage, recorded audio or third-party game art is packaged.
- AGES imported transparent 1024 × 1024 PNG sheets, checked structural motion constraints and exported preview atlases. The cast sheet orders Rowan drawing and releasing, then Cael observing and commanding. Single cels per state do not demonstrate animation quality. The actual game owns pose changes, attachment points, contact timing, particle paths and mobile composition. Source sheets and Blender file remain in the review kit. The release ledger and public release decision remain separate.
- The core sprite and biome remain in the required load set. Optional art may fall back to the earlier pose sheets, then to the original creature PNG. Other routes retain their local landscapes. No change to the Godot port or field movement is required.

## Reproduction

Run `npm run typecheck`, `npm run lint`, `npm run test:platform` and `npm run validate:content`. For browser qualification use the revision 5 test build, with Playwright Chromium available.

```sh
RELIQUARY_ELDERHALL_CANDIDATE=1 VITE_ELDERHALL_CANDIDATE=1 npm run build:web:test
export RELIQUARY_QA_CHANNEL=chromium
export RELIQUARY_STATIC_ROOT="$PWD/.vercel/output/static"
export VITE_ELDERHALL_CANDIDATE=1 RELIQUARY_ELDERHALL_CANDIDATE=1
node tests/browser/battle-stage-browser.mjs
node tests/browser/battle-feedback.mjs
node tests/browser/battle-input-parity.mjs
RELIQUARY_STARTER_LEAD=1 node scripts/journeys-ci.mjs --starters
```

The named routes start fresh and use controls, controlled draws and a coordinate probe. For a separate build without browser test hooks, run `node scripts/build-web.mjs --candidate`, then `npm run verify:web:runtime`, `node tests/browser/natural-starter-progression.mjs` and `node tests/browser/elderhall-candidate-offline.mjs`. Device thermals and native input require physical hardware.
