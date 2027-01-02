# Briar Road establishing shot

The Blender scene contains a continuous sculpted basin, raised roadsides and a stone arch with front, return and back surfaces. The game uses the existing Briar Road painting as the source of its marks and colors. The perspective camera moves from 35° to the reference angle along a short arc, with separate portrait framing. The camera volume was authored for this opening. Exploration and the normal side-on fight use their existing presentations.

## P1 implementation

| ID | Work | Evidence |
|---|---|---|
| P1.01 | Preserve the approved Briar Road painting as the texture source | Original `cinema/briar-road.webp` asset |
| P1.02 | Author the establishing shot as an editable Blender file | `assets/duel/opening-stage.blend` |
| P1.03 | Add a repeatable Blender build command | `tools/art-lab/duel/opening_stage.py` |
| P1.04 | Sculpt the continuous road and valley surfaces | Sectioned depth mesh in the scene |
| P1.05 | Raise both painted roadsides | Verge contour in `depth_at` |
| P1.06 | Give the oak and far stand separate depth | Two depth contours in `depth_at` |
| P1.07 | Separate the far wall from its meadow | Wall contour in `depth_at` |
| P1.08 | Model the stone arch from the painted opening | Separate stone ring with matching silhouette |
| P1.09 | Add the inner and outer return surfaces | Two-sided Blender rail of stone faces |
| P1.10 | Add an explicit rear façade | Separate Blender mesh object |
| P1.11 | UV-map stonework revealed during the move | Authored UVs over an existing clean stone region |
| P1.12 | Keep foreground ivy registered to the arch | Measured start, middle and end views |
| P1.13 | Continue the perimeter outside the painted camera | Coarser geometry around the authored plate |
| P1.14 | Keep the perimeter from repeating the central arch | Shader samples only the outer bands of the plate |
| P1.15 | Author and key the 35° Blender orbit | Editable camera keys and named timeline markers |
| P1.16 | Export compact indexed triangles | 6,889 vertices, 13,184 triangles, 16-bit indices |
| P1.17 | Implement perspective, depth and easing in the game | `opening-stage.ts` and orbit unit test |
| P1.18 | Return to the original camera direction | Progress 1 aligns pose with the reference projection |
| P1.19 | Adapt the shot to portrait | Portrait crop test and captured WebGL frames |
| P1.20 | Adapt the shot to landscape and short widescreen | Rendered at 915 × 412 and 1440 × 540 |
| P1.21 | Light the trail with gently moving dapple | Shader gain sampled from the presentation clock |
| P1.22 | Bound drawing cost and reuse the resident plate | 1280 × 800 ceiling and one upload per source |
| P1.23 | Preserve the painted fallback | Chromium with WebGL disabled and server-side test |
| P1.24 | Review the entire arc and correct visible defects | 78 WebGL frames plus the before/after visual inspection |

## Verification

Regenerate the scene and runtime mesh from the Reliquary root.

```sh
blender -b --factory-startup -P tools/art-lab/duel/opening_stage.py
node --test src/game/render/opening-stage.test.ts
```

Blender 4.3.2 generated the same packed geometry on repeated exports. Chromium with SwiftShader rendered 13 sampled frames across each of six viewports, including 915 × 412 and 412 × 915. All 78 draws reached the WebGL path. A pixel inspection across 4.7 million sampled points found five matches to the clear color, with no visible hole in the contact sheets. In a second session a forced WebGL failure returned control to the caller's painted fallback.

Early camera passes revealed striped grass, a repeated arch and distorted ivy. Smoothing the terrain depth, matching the arch to the painted ivy at the same surface depth, and narrowing which paint can repeat fixed the visible defects. A small residual distortion remains near the outer edge at the widest scopes. The pass is a painted relief with sculpted depth and a stone arch. Broader camera freedom would need additional hand-painted geometry and textures. Software Chromium measurements do not qualify the S25 Ultra or GTX 1650.
