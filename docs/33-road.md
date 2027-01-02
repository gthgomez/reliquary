# Briar Road 3.3

The Emberkit and Gutterrat encounter on Briar Road in the Elderhall candidate uses the same WebGL2 stage for the entrance, Cinder, Nip, sigil casting and the new companion greeting. Other pairings, other locations and trials retain their existing renderers. If the mesh, rig, artwork or WebGL2 context is unavailable, the game can use the illustrated scene. The tile campaign and its save format remain intact.

## Run and inspect

Use Node 24 with the project's installed dependencies. Build the candidate and serve the static output over localhost.

```sh
RELIQUARY_ELDERHALL_CANDIDATE=1 VITE_ELDERHALL_CANDIDATE=1 node scripts/build-web.mjs --candidate
python -m http.server 8765 --bind 127.0.0.1 --directory .vercel/output/static
```

Open the served root with **#briar-walk** to inspect the stage. Hold Walk or W to follow the trail. Back or S retraces it. Drag to look around or turn with A and D. The walk samples the Blender collision mesh up to the far side of the open arch. Return flies back to the encounter camera. This is a guided location study with a fixed route. Normal campaign navigation still uses the map. The separate offline encounter sample offers Enter battle at the end of the walk.

For ordinary play use the candidate, select Emberkit, then meet Gutterrat on Briar Road. A first encounter sweeps 60 degrees, cuts to Rowan, follows Emberkit's landing, then shows Gutterrat's challenge. Skip, repeat and reduced motion shorten or remove the introduction. Use Skills and Cinder for the ground response. A hit leaves a world-space scorch that cools in four seconds and disappears after twelve. Binding begins at Rowan's held talisman. After a successful bind both characters move into the space left of the reward panel on wide screens.

## What to verify

Run browser checks with RELIQUARY_QA_CHROMIUM set to a Chromium executable with WebGL2 support. Use the default static output or set RELIQUARY_STATIC_ROOT to a clean candidate snapshot.

```sh
npm test
npm run test:pwa
node tests/browser/briar-depth.mjs
node tests/browser/briar-motion.mjs
RELIQUARY_STAGE_WEBGL=1 node tests/browser/road-entrance.mjs landscape
RELIQUARY_STAGE_WEBGL=1 node tests/browser/road-entrance.mjs portrait
RELIQUARY_DUEL_PATH=gpu node tests/browser/battle-duel.mjs
RELIQUARY_DUEL_PATH=gpu RELIQUARY_PACT=1 node tests/browser/battle-duel.mjs
RELIQUARY_DUEL_PATH=cpu RELIQUARY_PACT=1 node tests/browser/battle-duel.mjs
RELIQUARY_DUEL_PATH=painted RELIQUARY_PACT=1 node tests/browser/battle-duel.mjs
```

The motion check compares pixels in three fixed windows with the camera stationary. It rejects a changed buffer size and repeats in reduced motion. The actor check compares visible pixels behind half and full occluders. Neither qualifies sustained performance or art quality. See [the Blender set](33-set.md) and [actor limits](33-cast.md). Use the corresponding AGES road33 review and projection checks on the saved master before comparing the live camera.

## Remaining qualification

Use **#road-timing** for an opt-in local frame report. Test the same route for 20 minutes on the actual target laptop and phone. Record device, resolution, graphics backend, power mode and the visible renderer separately. Export and reset for cold, warm and late samples. Compare command and animation p95 to the proposed 33.5 ms budget. Investigate repeated 100 ms stalls, shifts in resolution and thermal slowdown. Browser callbacks alone cannot establish GPU presentation or a physical device pass.

The oak, arch, road and near banks have depth. Far hills use painted texture samples, distant trees use crossed foliage planes and Rowan uses a painted depth relief. A wider camera needs new painted turn poses. Match the quality of the warm oak and flowers in 3.2 by painting the close masonry, bark and canopy locally. The next reuse test is one Binding Grove clearing after performance and contact have been checked on hardware.
