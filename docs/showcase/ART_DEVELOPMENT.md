# Reliquary | Art development — December 2026

[Back to Reliquary](../../README.md) · [Play the public build](https://reliquary-dusky.vercel.app/) · [Earlier gameplay capture](README.md)

The art direction is a handcrafted-looking painted 2D world with selective dimensional characters, layered lighting and animation. This page is a development showcase, not a claim that all pictured work is shipped.

## Current game

![Elderhall](art-2026-12/elderhall-desktop.webp)

| Binding Grove | Crownpool |
| --- | --- |
| ![Binding Grove](art-2026-12/grove-desktop.webp) | ![Crownpool](art-2026-12/crownpool-desktop.webp) |

Welcoming timber architecture, warm moss and copper, readable walkways, the ancient grove and water-rich shrines. These are actual 1280 × 800 Chromium captures from a locally built review artifact of [6b4e2bab](https://github.com/gthgomez/reliquary/commit/6b4e2bab478be761be730ad4f2511fc194227e9b), with prepared saves and ordinary keyboard movement. They are not concept renders or a fresh uninterrupted playthrough. The public deployment is independently pinned to that revision at the capture date; this does not assert the screenshots were captured from the hosted deployment.

## Rowan: standing design study 11

![A, G and H study comparison](art-2026-12/rowan-study-11.png)

Four views of A (painted reference), G (previous sculpt) and H (the latest standing candidate), presented at 170 visible pixels ×2. H retains G's face and explores stepped hair tips, diagonal gold highlights and an opened cloak. It is an original Reliquary development study, not a final selection, rig, animation or live game asset. The higher source-art dimensions do not establish readability at the current gameplay size. The editable Blender sources and working references remain private.

## Binding Grove: an art-directed evening

| Existing 19:00 lighting | New focused moonlight |
| --- | --- |
| ![Original full game](art-2026-12/grove-night-base.webp) | ![Candidate full game](art-2026-12/grove-night-candidate.webp) |

The candidate uses a small cached world-aligned material light derived from the existing registered art. The ritual clearing gains soft illumination without replacing the daytime painting. Both shots were captured through the full local web game, at the same prepared save, camera and time. Normal keyboard movement advanced to the same tile and minute in both builds. Fresh matched daylight screenshots of Elderhall, Grove and Crownpool were pixel-identical. The original lab measured 60 isolated engine routes across five treatments; the selected result was subsequently combined and checked in the local web build. This is not a physical phone performance result.

Candidate implementation: [scene art](../../src/game/render/scene-art.ts) and [Grove lighting](../../src/game/render/grove-lighting.ts).

## Rootgrasp: grounding combat motion

![Rootgrasp at impact, original versus grounded candidate](art-2026-12/rootgrasp-impact.jpg)

This comparison is from the isolated actual-engine battle canvas at 335 ms. The candidate follows the existing attack timeline and makes contact legible on a hit, with a separate miss and reduced-motion treatment. The earlier lab compared 48 runs across three approaches, with identical authoritative combat outcomes for 16 matched conditions. Candidate implementation: [battle creature animation](../../src/game/render/battle-creature-anim.ts).

## Qualification and scope

The two renderer candidates were reapplied without changing their archived source bytes to the exact 6b4e2bab source base. Local checks on December 24: typecheck passed; 767/767 tests passed; lint had zero errors (12 warnings); content validation passed; web review build, web-shell check and production-runtime hook check passed. Eight scene runs passed in the fresh baseline/candidate comparison (three daylight maps and one evening map per build). All three daylight pairs were decoded-pixel identical, and the evening pair had the same movement outcome. The checks are Chromium software-browser evidence, not physical S25 Ultra/ROG-14 results or hosted acceptance. Rootgrasp's isolated game-canvas image is not a new full-product battle capture.

| Artifact | SHA-256 |
| --- | --- |
| Original local review build | `d98ed39471c1d69665d4698e582cfb2951a2167c397e40df47b9ad6ea81870a9` |
| Combined local review build | `388e430b233ad1069c78883d474b0032f8d4d9572d2c82ec5840cd8db67fc7f7` |
| Rowan study 11 image | `780b647c831beebcc7bcb002f8ae2954fee82ca753fe5a1592baf448d956d067` |
| Grove lighting source | `78906c13fdf8d636346e72562fef71b9a3487b7ce21d18c1fb5c456554223be1` |
| Scene-art source | `8bb77d5c568a4128e1cbccb334e9656d771cf53935c46e525f9216a09b3613b0` |
| Rootgrasp animation source | `f3b3c70c7e5d7d438cae0995680ba69c75ecdf598c46b281a77150875221b9d3` |

[Capture evidence and reproduction](art-2026-12/CAPTURE.md). These review images are published for the project showcase, not source-art redistribution or a new license. See the [project license](../../LICENSE) and [asset provenance](../ASSET_PROVENANCE.md). No private source masters, references, credentials, or internal research archive is included.
