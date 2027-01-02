# Reliquary 3.1 • Briar Road

This pilot targets the revision 5 web candidate and a wild Gutterrat against Emberkit on Briar Road. The roadmap supplied phase budgets. The numbered checks below translate those budgets into specific work. They include retained features tested for regression, new features, alternatives evaluated in Blender and open physical tests. A row is not a claim of independent human approval.

## P0 • Comparison controls (10)

1. Compare to the local 3.0 tree c446ef4 and retain its painted fallback.
2. Preserve the painted Mill control and compare at phone size.
3. Use the command painting to judge Rowan's face and cloak.
4. Check the recording's location reveal near 35 seconds.
5. Check its entrance performances at 37–46 seconds.
6. Compare menu replacement at 46–54 seconds.
7. Compare the recoil at 58 seconds.
8. Compare the environmental aftermath at 60–61 seconds.
9. Freeze a level-five Emberkit save with three sigils of each type in the entrance test.
10. Compare the original 915 × 412 HUD area of 36.3% with the compact layout using the two cards and dock.

See [the Blender stage](31-stage.md) for P1 (24).

## P2 • Rowan (22)

The alternative model is a study. Rebuild it with the command at the top of tools/art-lab/duel/rowan_study.py. The production branch selects the painted version in rowan-pact.ts. Do not infer a full in-game skeletal Rowan from this Blender experiment.

1. Build an editable 18-bone alternative.
2. Construct the head and facial planes.
3. Layer swept hair locks.
4. Add gaze and brow shapes.
5. Wrap a separate cloak surface.
6. Build boots with connected ankles.
7. Attach a satchel at the hip.
8. Shape the gloved hands.
9. Link the talisman to the palm.
10. Add a cord at the grip.
11. Key the draw.
12. Key the offer.
13. Key the channel.
14. Key the settle.
15. Check soles across the four keys. Correct the floating boots.
16. Check the wrist path against talisman position.
17. Render front and three-quarter cameras.
18. Compare to the painted cel. Reject the younger, segmented 3D study for production.
19. Register six painted draw and command beats in the opening cut.
20. Track the held glyph to the hand with additive illumination.
21. Reframe for portrait and landscape. Retain the painted face and cloak.
22. Open quality gap — smooth the full-body performance without losing the face. The accepted runtime still cuts between poses.

See [the creature and motion catalog](31-actors.md) for P3 (24) and P4 (32). Supporting actions are available in Blender and the packs. They are not all encounter actions.

## P5 • Director (22)

The engine selects the encounter and passes one presentation clock to road-script.ts, road-opening.ts and cinematic-stage.ts. The session remains responsible for consequences.

1. Gate the directed opening to the candidate map and pair.
2. Determine prior sighting before recording the new one.
3. Use 5,200 ms on the first normal sighting.
4. Use 1,200 ms on a known opponent.
5. Preserve Fast pacing.
6. Preserve Instant bypass.
7. Respect reduced motion.
8. Pause on hidden tabs.
9. Give the environment 0–1,100 ms.
10. Cut to Rowan at 1,100 ms.
11. Track the talisman through the arm extension.
12. Cut to Emberkit at 2,150 ms.
13. Synchronize paw landing with the 2,550 ms event.
14. Cut to Gutterrat at 3,150 ms.
15. Limit lateral entry travel on narrow displays.
16. Settle into a wide shot at 4,500 ms.
17. Reject stale dock metrics on the handoff. Verify both orientations before command.
18. Hide controls until command, apart from Skip.
19. Consume skip input before any battle decision.
20. Exercise skips at twelve times around the impact and camera cuts.
21. Confirm one announce, impact and command handoff per session.
22. Advance the scenario simulator through intro without counting it as a turn.

See [the compact controls](31-hud.md) for P6 (16).

## P7 • Contact and magic (22)

Reviewed beside the prior Cinder and binding behavior. See duel-ground.ts, duel-actor.ts, road-opening.ts and rowan-pact.ts.

1. Match the charge to the held charm.
2. Use a low sweeping light for the ally entrance.
3. Grow a warm landing ring beneath the paws.
4. Lift sparks as Emberkit appears.
5. Kick dust at landing.
6. Scatter grit at Gutterrat's braking point.
7. Add a second burst on the tail accent.
8. Track the Cinder release at the mouth.
9. Move the spill toward the target.
10. Gate the impact wake on actual damage.
11. Direct the debris along the attack axis.
12. Give fire a longer, warmer decay than physical hits.
13. Retain a ground scorch through later turns.
14. Preserve bite registration at the defender's guard.
15. Gather binding energy at the held sigil.
16. Keep the traveling stream separate from summoning.
17. Draw Common's simple seal.
18. Draw Thorn's wavy bands and leaf.
19. Draw Relic's tilted orbits and star.
20. Composite front and rear arcs around the rat.
21. Branch to the rejection animation with a broken seal.
22. Branch to acceptance and the kneeling companion shot.

## P8 • Spatial sound (12)

The nine new effects use procedural buffers, separate from the existing score. Each is dispatched on crossing its time marker. Check road-script.ts and audio.ts.

1. Hedge rustle on the right.
2. Cloth movement on the left.
3. Charm transient at the draw.
4. Moving pan on release.
5. Paired paw contact.
6. Grit scrape on braking.
7. Short sniff.
8. Modulated growl.
9. Tail contact.
10. Keep noise generation independent from encounter rolls.
11. Bound active voices, reuse buffers and stop them on skip.
12. Verify nine stereo connections, both pan directions and no repeated events under uneven steps. Speaker balance remains unqualified.

## P9 • AGES (20)

Use ages_blender/DUEL_REVIEW.md in the AGES branch. Run the checker once per Blender master. Reject changed inputs. The earlier workflow was quicker for a direct single-actor export, so a deep audit is separate from that edit loop.

1. Inspect an individual pack without a game runtime.
2. Support RD01 and its eight clips.
3. Validate RD02 and its 24-clip order.
4. Reject bad headers and lengths.
5. Check vertex influences.
6. Check normalized weights.
7. Bound triangle indices.
8. Match bone count.
9. Require the authored action range.
10. Evaluate 25 samples per action.
11. Compare parented deformation matrices against fixed-point payloads.
12. Check mouth sockets.
13. Check chest sockets.
14. Check tail references.
15. Reject nonfinite or out-of-tolerance values.
16. Reject fully frozen tracks.
17. Reject identical action tracks.
18. Record distinct poses, seams and hashes.
19. Restore action, transforms and frame and protect prior evidence from overwrite.
20. Fingerprint pack, master, checker and optional camera dependencies before and after sampling.

## P10 • Qualification (16)

1. Run candidate type checking.
2. Run the Node regression suite, including the normal versus Fast and Instant journey.
3. Enter from New Game, take the Grove pact and win on Briar Road with Emberkit.
4. Check victory rewards and reload.
5. Replay Cinder, Nip, Strike on CPU.
6. Check actual WebGL actor draws using software SwiftShader. Default browser settings can select CPU.
7. Deliberately break the rig and verify the painted fallback wins.
8. Check the full first introduction and final cut in two orientations.
9. Check repeat, Fast, Instant and reduced motion.
10. Exercise the four commands and More at five sizes and two text scales.
11. Check failed Common, a counterattack and successful Thorn.
12. Reload and verify party, one Common and one Thorn consumed.
13. Check skill and binding advice for all starters and the existing Cael battle.
14. Open — profile sustained play and thermal behavior on physical S25 Ultra.
15. Open — profile sustained play and frame-time tails on physical GTX 1650.
16. Open — obtain unaided human readability and artistic preference results.

### Reproduction

Use the candidate environment and build instructions in [BRIAR_DUEL.md](BRIAR_DUEL.md). Use a clean browser context and a compatible Chromium executable. Set RELIQUARY_STAGE_WEBGL to 1 for the indexed stage assertion where WebGL is available.

```sh
node tests/browser/road-entrance.mjs
node tests/browser/road-entrance.mjs portrait
node tests/browser/battle-compact-hud.mjs
node tests/browser/living-pact-battle.mjs
RELIQUARY_NATURAL_STARTER_ONLY=emberkit node tests/browser/natural-starter-progression.mjs
RELIQUARY_PACT=1 node tests/browser/battle-duel.mjs
```

### Art decision

The painted road, stonework, welcome gesture and warm light are the closest matches to the Mill. First renders of the arc stretched the terrain and doubled the arch. The revised relief retains some edge distortion but removes that repeated landmark. The final shot used a stale command-panel height and painted a second road below the first. The new full-height handoff was inspected in portrait and landscape. The recording still leads on continuous trainer acting and interaction with moving water. The opening uses an authored relief, and the battle still composites actor projections over painted shots. No unrestricted 3D world or hardware performance claim is implied.
