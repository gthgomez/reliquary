# Reliquary 3.2 • Briar Road

Use the Elderhall candidate web build. This work is scoped to the Emberkit and Gutterrat encounter. The starter selection, battle rules, save format and release promotion stay unchanged.

| Area | Implementation | Constraint |
| --- | --- | --- |
| [Rowan](32-rowan.md) | A depth-weighted painted rig with five Blender actions follows the palm through draw, charge and release. Standing on the rise keeps the boots above Emberkit's tail in the wide command shot. | The face comes from the approved paintings. The silhouette needs additional side and rear views before a reverse shot will work. |
| [Creature surfaces](32-creatures.md) | The new coats remove repeated scales. The two rigs retain their independent attacks, reactions, facial details and sockets. | High-frequency fur detail has softened. Additional directional brushwork would help the shoulder and muzzle close-ups. |
| [Stage](32-stage.md) | A 35° camera arc uses sculpted geometry and moving vegetation. Wind pivots and weights remain editable in the master. Fire and sigil light reach the creatures. Sparks and coals outlive a Cinder hit. | Tactical views still use authored projections. The ground mark follows the enemy's stage position through cuts. It is not yet an independent world-space decal. |
| Motion | Interruptions take their outgoing sample from the blended deformation, including sockets. The mix cannot carry past an authored strike or release. Reduced motion, discontinuous time and fast mode bypass it. | A camera cut can still hide the transition. The shot order is unchanged. |
| Device measurement | Opt-in animation frame report with phase and orientation breakdown, export and reset. | Physical phone heat, frame presentation, memory and touch latency remain unverified. |

## Repeat the encounter

```sh
export RELIQUARY_ELDERHALL_CANDIDATE=1 VITE_ELDERHALL_CANDIDATE=1
node scripts/build-web.mjs --candidate
export RELIQUARY_STATIC_ROOT="$PWD/.vercel/output/static"
node_modules/.bin/tsc --noEmit
npm test
RELIQUARY_NATURAL_STARTER_ONLY=emberkit node tests/browser/natural-starter-progression.mjs
node tests/browser/road-entrance.mjs landscape
node tests/browser/road-entrance.mjs portrait
node tests/browser/battle-compact-hud.mjs
node tests/browser/living-pact-battle.mjs
RELIQUARY_DUEL_PATH=cpu node tests/browser/battle-duel.mjs
RELIQUARY_DUEL_PATH=painted RELIQUARY_PACT=1 node tests/browser/battle-duel.mjs
RELIQUARY_DUEL_PATH=gpu RELIQUARY_ROWAN_WEBGL=1 RELIQUARY_PACT=1 node tests/browser/battle-duel.mjs
```

Use a WebGL-capable browser for the final case. Set RELIQUARY_QA_CHROMIUM to the executable if needed. A software WebGL driver can exercise the shader path without measuring a physical GPU. To review Blender exports, use the AGES 3.2 branch and follow its DUEL_REVIEW.md and STAGE_PLAN.md in ages_blender. Keep captures and saves outside the repository.

## Phone qualification remains open

1. Record device, browser, display rate, power mode, build hash and whether the phone is charging. Start cold. Add `?roadTiming=1` to the candidate URL or select the timing option in the review copy. Ordinary play collects nothing.
2. Play the full introduction, then Cinder, counterattack and binding. In a separate encounter take the knockout route. Inspect the glow at the wrist, contact at the ground and status bar clearance in portrait and landscape. Test Fast, Instant, Skip and reduced motion separately.
3. Tap **Frame report** and save JSON. The game continues while the report is open. Measurement pauses while the dialog or another app is in front. Reset between cold and warm sessions. Repeat after 20 minutes. Keep the early and late samples separate.
4. Compare against 3.1 on the same hardware and refresh rate. Collect physical presentation and thermal evidence separately. Browser callbacks can arrive even if a compositor drops frames. Investigate consecutive intervals over 50 ms and individual stalls above 100 ms at each camera change. A proposed first target is p95 no higher than 33.5 ms.

## Direction

The comparison footage makes camera movement easy to follow because the ground, actor turns and contact effects agree across shots. The Mill reference has stronger painted edges, especially through the hair, sleeve and coat. The next experiment is one navigable road, with the near oak, stone verge, arch and actors in one depth buffer. Keep distant mountains painted. Compare a turn through 60° with the present arc before using this design for the Grove.
