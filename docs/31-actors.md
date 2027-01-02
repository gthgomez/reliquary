# Reliquary 3.1 creature modeling and motion

Briar Road uses two independently skinned, vertex-painted Blender meshes. The coat changes emphasize large cinnamon and umber shapes, a cream muzzle and clear eye on Emberkit, and a low blunt profile, pale teeth and a hooked tail on Gutterrat. The desktop reference recording still shows cleaner motion between shots. The current game retains separate actor projections and a 2D compositing pass. The contact sheet from the game rasterizer is a useful look check and does not qualify the merged encounter or physical device performance.

Open the saved originals in Blender 4.3.2 under `assets/duel`. The editable source is in `tools/art-lab/duel`. Both characters expose 24 actions. Twelve use dedicated poses. Twelve adapt a source performance through a shared, ground-relative foot solve or add acting cues. Many supporting clips are available in Blender and the runtime pack for later use. The encounter selects its main actions and new reaction branches explicitly.

## P3 creature modeling

| Item | Work | Evidence |
| --- | --- | --- |
| P3.01 | Emberkit warm color masses | Chest and body use copper paint with separate darker dorsal shading |
| P3.02 | Emberkit softer coat | Lower tufts rooted beneath the base surface |
| P3.03 | Emberkit smoother flank paint | More samples and longitudinal shading in the vertex colors |
| P3.04 | Emberkit cream chin | Separate weighted mandible and buff cheek patches |
| P3.05 | Emberkit readable eye | Lateral almond eyes with two catchlights and lid deformation |
| P3.06 | Emberkit eye camera framing | The idle side view keeps more muzzle and cheek in frame |
| P3.07 | Emberkit silhouette | Tall ears and a continuous fire-colored brush retained in shadow |
| P3.08 | Emberkit independent ears | Cupped pinnae, ear tip controls and separate formation from head |
| P3.09 | Emberkit tail silhouette | Continuous skinned root and broad orange plume |
| P3.10 | Emberkit ground-relative paws | Fore and hind limbs use independent chains and toe geometry |
| P3.11 | Gutterrat undercoat | Continuous shaded mesh with additional stations around the forms |
| P3.12 | Gutterrat scale reduction | Shorter, thinner guard locks follow the continuous coat |
| P3.13 | Gutterrat cheek breakup | Reduced contrast and relief on swept cheek locks |
| P3.14 | Gutterrat incisors | Two elongated upper teeth and an independently articulated mouth |
| P3.15 | Gutterrat nose | Vertex region reweighted to a separate nasal bone |
| P3.16 | Gutterrat whiskers | Separate left and right controls with blended roots |
| P3.17 | Gutterrat paws | Distinct outlined digits and less saturated coral color |
| P3.18 | Gutterrat tail | Ringed tapered spiral with eight chains and muted highlights |
| P3.19 | Editable masters | Both Blender files and generation scripts supplied |
| P3.20 | Skin checks | Decoder rejects incorrect indices and skin totals |
| P3.21 | Vertex budget | Both rigs under 24,000 runtime triangles each |
| P3.22 | Colored export | Both rigs export linear vertex paint as sRGB bytes |
| P3.23 | Multiple angle check | Software silhouette and sockets inspected from front, side, rear |
| P3.24 | Visual iteration | CPU contact sheet compared old and new. Reduced visibly hard ridges in both coats |

## P4 creature animation

Each row below describes the Blender action and the level of authorship. All 24 actions on each creature are baked into RD02 with 25 evaluated frames. Per-clip geometry tests sample every frame and reject frozen midpoint signatures and under-floor geometry. A runtime status describes wiring in this encounter.

| Item | Action | Choreography | Runtime |
| --- | --- | --- | --- |
| P4.01 | Idle | Dedicated breathing and independent ears, lids and tail | Default |
| P4.02 | Observe | Idle variant with turn and listening cues | Available in pack |
| P4.03 | Pant | Idle variant with jaw and chest pulses | Available in pack |
| P4.04 | Summon | Reduced landing variant | Available in pack |
| P4.05 | Landing | Dedicated forepaw-first arrival, compression and recovery | Opening |
| P4.06 | Challenge | Dedicated threat expression, low stance and mouth opening | Opening |
| P4.07 | Walk | Reduced-stride gait variant | Available in pack |
| P4.08 | Run | Dedicated diagonal gait with closed loop | Approach and switching |
| P4.09 | Brake | Landing variant with compressed approach | Available in pack |
| P4.10 | Turn | Idle variant with eyes and head lead | Available in pack |
| P4.11 | Strike | Dedicated lunge and recoil over planted feet | Strike and Nip |
| P4.12 | Heavy | Strike variant with changed momentum | Available in pack |
| P4.13 | Cast | Dedicated windup through mouth release | Cinder |
| P4.14 | Special | Cast variant with increased drive | Available in pack |
| P4.15 | Recoil | Dedicated defensive motion then recovery | Damage |
| P4.16 | Stagger | Shorter recoil variant | Available in pack |
| P4.17 | Recover | Retimed recoil variant | Available in pack |
| P4.18 | Bind | Dedicated ritual resistance | Unresolved binding |
| P4.19 | Reject | Dedicated brace and shake | Failed binding |
| P4.20 | Accept | Dedicated lowered head and folded shoulders | Successful binding |
| P4.21 | Victory | Dedicated leap and reaction | Victory |
| P4.22 | Defeat | Dedicated fall with clearance | Knockout |
| P4.23 | Alert | Reduced challenge variant | Available in pack |
| P4.24 | Step | Reduced walk variant | Available in pack |
| P4.25 | Entry clock | Shared director time selects landing and challenge | Unit tested |
| P4.26 | Repeat timing | Repeat approach stops before challenge playback | Unit tested |
| P4.27 | Reduced motion | Idle pose bypasses entry performance | Unit tested |
| P4.28 | Binding branches | Clips switch at the result marker | Unit tested |
| P4.29 | Ground sweep | 1,200 pose samples across both packs with floor constraints | Unit tested |
| P4.30 | Idle and run seams | Closing frames exactly match initial frames | Unit tested |
| P4.31 | Contact sockets | Mouth and chest project with the same skinned pose | Unit tested |
| P4.32 | Older cached packs | RD01 maps supported cues to equivalent original clips | Unit tested |

The runtime catalog is in `src/game/render/duel-rig.ts`. The source catalog is in `tools/art-lab/duel/actions.py`. Keep the order consistent when changing the binary format.

```sh
node --test src/game/render/duel-rig.test.ts src/game/render/duel-ground.test.ts
```
