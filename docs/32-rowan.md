# Rowan's painted animation in Reliquary 3.2

The Briar Road candidate renders Rowan with his existing painted eyes, hair, hands, cloak, and colors. The Blender source is `assets/duel/rowan-motion.blend`. It contains 16 parented landmarks, a UV-mapped textured relief with 1,089 skinned vertices, an orthographic camera and five editable actions. The front arm and wrist rise from the chest during release and the cape shifts back in depth. The source packs the original command sheet for inspection in Blender. The game uses both original painted sheets and samples every action from the existing presentation clock.

| Action | Runtime use |
| --- | --- |
| Signal | Idle look, reach into satchel, show the hanging charm, gather it, wind up, and extend it |
| Pact | Draw, charge, push, hold through the result, and settle |
| Command | Wind-up, point toward the foe, hold, and recover |
| Greet | Lower the body, extend the hand, and kneel with the companion |
| Idle | Move chest, head, and cape gently above planted soles |

At each draw, the game samples the same bone path for the painted mesh and sigil center. A small yaw reveals the relief's depth and shifts the light with it. Original cels supply the distinct painted silhouettes. The renderer briefly blends landmark-aligned cels during each switch, with a shorter blend for the large cape-and-arm change on release. A reused smaller canvas handles distant framing. Reduced motion and Fast keep the original stable cels. If WebGL is unavailable, an unskinned painted pose and its own sigil socket remain visible.

## Comparison

- **3.1** kept the expression, cloak trim and satchel in matching cels, with larger step changes at the draw and push. In 3.2 the eye line and shoulder approach the next position ahead of the same painting changes. The planted idle reads more naturally. Brief softening at differently painted sleeve and cape edges can still be seen if paused in the blend.
- **Rowan at the Mill** remains the visual control. Its facial line, warm leather, scarf and green cape carry through to the moving actor. The full-volume 3.1 3D study still reads younger and has a more segmented silhouette. The relief preserves the preferred portrait but permits only modest view changes.
- **Reference gameplay around 0:38–0:42** gives the trainer three-dimensional shoulder turns and a convincing whole-body preparation before the creature appears. Rowan's held charm and gaze remain distinct. His near-profile view has shallower volume and less range for turns and cloth self-shadowing. Neither the controlled reel nor the portrait comparison qualifies Android frame pacing.

## Rebuild and verify

Run the baker from the repository root using Blender 4.3.2 or compatible. The resulting TypeScript is deterministic across identical inputs. The source file contains original project art.

```sh
blender -b -t 2 --factory-startup --python-exit-code 1 \
  -P tools/art-lab/duel/rowan_motion.py -- \
  assets/duel/rowan-motion.blend src/game/render/rowan-motion.generated.ts
node --test src/game/render/rowan-motion.test.ts
```

Checks include a repeated export comparison, reopening the saved source and evaluating its deformed Blender mesh, 197 sampled poses, finite subframes, a seamless planted idle, a changing depth-aware talisman position, and exact atlas selection at adjacent targets. An isolated candidate accepted **116 skinned Rowan draws** during the Common failure and Thorn success browser replay. A forced WebGL failure replay reached the same outcome with **zero skinned draws** and the painted fallback. The image counter measures what reaches the actual game canvas. SwiftShader confirms the render path but measures software graphics.

After producing the candidate, use the QA browser options in BRIAR_DUEL.md. Set RELIQUARY_ROWAN_WEBGL to 1 on a WebGL-capable browser to check the skinned draw path.

```sh
RELIQUARY_PACT=1 RELIQUARY_ROWAN_WEBGL=1 node tests/browser/battle-duel.mjs
RELIQUARY_PACT=1 RELIQUARY_DUEL_PATH=cpu node tests/browser/battle-duel.mjs
```

Future authoring should move the landmark edits into Blender and assign separate painted pieces to turning shoulders, cape surfaces and hands. Cross-check the shape at two camera angles before adding facial expressions. Use both a close view and a phone-size capture with the same sigil timing, then check that the shoulder turn reads without spell effects.
