# December 24 scene capture

- Baseline source: `6b4e2bab478be761be730ad4f2511fc194227e9b`.
- Node 24.24.0, npm 11.21.3, Chrome for Testing headless shell 131.0.6778.33.
- Local revision-5 review web artifact, 1280 × 800, no test mutation hooks, prepared save, keyboard movement. No device or hosted equivalence asserted.
- The baseline and combined-candidate files were built independently. The three daytime shots (Elderhall, Grove, Crownpool) had no decoded pixel differences between builds. All eight scene runs passed, with no recorded page/HTTP errors.
- The fresh evening comparison changes only the existing Grove fixture's world time to 1140 (19:00) in a local copy of the original capture script. Both runs started Grove (8,8), moved north to (8,7), and advanced from minute 1140 to 1141. The candidate preserves the original daytime image, and both night captures are full web-game screenshots.
- Images exported as lossless WebP; decoded RGB checked equal to the exact PNGs.

Reproduce the current day captures with the existing [art capture script](../../../tests/browser/art-workflow-capture.mjs) from a clean checkout. Use `npm ci`, then `node scripts/build-web.mjs --candidate` and `node scripts/assert-production-web-shell.mjs`. Pass the actual commit and the artifact SHA printed by the build, an output directory outside the static tree, and `elderhall grove crownpool --viewport=desktop`. Set `RELIQUARY_QA_CHROMIUM` to a compatible installed Chromium binary. For the evening comparison use a local copy of the capture script with the Grove scenario set to `worldMinutes: 1140`, leaving all other fixture fields unchanged.

| File | SHA-256 |
| --- | --- |
| elderhall-desktop.webp | b1c983144c3c6a989e7c71c5289819da810b954e17480629a67bdfcc868fe72f |
| grove-desktop.webp | 44298981c54628bdd48f5b2ae94867573f6f1a61befc8669aad8f837b7ce45e4 |
| crownpool-desktop.webp | e13058943cac41f52c828b4dbc0d832724f4dc6fa67b252efa4f604bf80d9867 |
| grove-night-base.webp | b9141f57593cdbeeb8fb8f5b5598b45796b60bf75969a320e68470adaeb86c7d |
| grove-night-candidate.webp | 0cda97e6b922b6cf13358caf9811b9b3011efe87191f9b97d5c7752521873793 |
| rowan-study-11.png | 780b647c831beebcc7bcb002f8ae2954fee82ca753fe5a1592baf448d956d067 |
| rootgrasp-impact.jpg | bb49afce3453d53e8b917902d0f1eed32c0603b8318088ba317166d7018215f0 |

The Rowan and Rootgrasp images are retained verbatim from the original development-study output. The full source models and references are private.
