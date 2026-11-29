# Immersive exploration UI

The owner established Immersive as the default in November 2026. The [canonical design contract](https://docs.google.com/document/d/1Nq7JQHoyICZ9n7HOaUaziHoxuTofNTfaP_RJ5dcnaZM/edit) carries that decision, its scope and dated qualification. The campaign starts from the Elemental Ascension review branch at `a4f73a3697beb11dde22f08cda35963e7f635143`.

## World and controls

- Ordinary Immersive exploration shows the world, movement, an eligible interaction and one Menu control. Optional Compact and Classic modes add status information. Objective tracking and the classic controller are independent choices.
- Arrival is a presentation of a committed map entry. Resizing, menu closure and battle completion leave ordinary introductions idle. A ten-second revisit delay suppresses boundary jitter. A location introduction overlays the canvas without changing its geometry.
- The authored arrival rules distinguish visits to Elderhall and Briar Road, discovery of Ashenbarrow, and discovery of Cairn Vault and Meridian Well. First arrivals respond to actual travel. Loading a journey presents an ordinary introduction. Prior story evidence prevents a replacement receipt and preserves the existing Chronicle bytes.
- The engine chooses the same visible facing target for confirmation and the displayed verb. Contextual taps carry a target key so a delayed tap cannot act after the avatar moves or another surface owns input. Beginning a modal, battle or transition releases held input.
- The game shell uses dynamic viewport height and applies safe insets at its outer boundary. The stage supplies actual geometry to the existing pixel-art renderer. Permanent world UI and the touch dock reserve their own budgets. Transient notices stay out of both measurements.

## Information and continuation

- Lantern brings together place, crowns, current objective and access to the existing detailed surfaces. Battle and dialogue continue to own their controls and scene information.
- Offline Settings reflect the package verifier and present a recovery action. A downloaded controller alone establishes neither cache integrity nor completeness. Failed saves retain an actionable warning until a durable write succeeds or the protected operation leaves the current journey.
- Soft feedback expires and uses the engine's committed state. Failure recovery preserves the guarded update and existing save positions. Keep earlier qualification history in dated records.
- Exploration uses one transient presentation slot and yields to durable save recovery. Pending achievements, objective changes, critical health and saved location discoveries survive modal ownership and background interruptions. The latest routine activity replaces the previous activity. Battle and menu feedback remain beside their actions.
- Location discovery ceremonies depend on a successful write. Later saves can complete a pending receipt after storage recovery. Presentation reads these receipts and never grants rewards. The Lantern summarizes injured party members and Party gives their individual HP and condition. Reordering the party leaves already presented health episodes intact.

## Qualification

Run `npm run typecheck`, `npm test`, `npm run test:browser -- --suite=all` and the probe-free browser checks in `tests/browser/immersive-behavior.mjs` and `tests/browser/immersive-notices.mjs`. The trial fixture sets the Chronicle one quest short of its milestone and equips a highly trained companion. The fight, epilogue, menu interruption and save assertions use actual controls and durable state. The sanctuary fixture rejects a real storage write and recovers from the offered retry. The health lifecycle test drives a browser visibility event and separately exercises the Lantern and Party. Use a local review build for candidate browser evidence. Compare identical save state and viewport dimensions against the immediate baseline and report overlay coverage separately from reserved control space. Treat physical PWA qualification as a separate evidence lane.

Historical render contracts remain in [Shared render and HUD interface](shared-render-hud-interface.md).
