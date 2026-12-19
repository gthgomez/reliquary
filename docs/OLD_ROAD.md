# The Old Road · E38–E44

This preview builds on the accepted walk in #111 at 45d4d71. Keep preview provenance and production clearance separate.

- E38–39. Use the second study's centered wordmark, four-point seal and floating labels. Native buttons preserve Start, Continue and Journeys, including save protection and disabled states. Up and Down, mouse hover, the wheel and vertical swipes move the paired diamonds without activating anything. Zoomed views retain native scrolling. Tap a label or press Enter on a focused option to activate. Check empty space beside and between the labels with real touch events because mobile browsers can redirect near misses. Offline setup remains accessible.
- E40–42. Match the original background's cover geometry, including the portrait 58% crop. The scene follows the slot prepared for Continue without advancing its clock. New games use sunset. Saved minutes use daylight at 06:00, sunset at 16:00 and night at 18:00. Legacy saves use the game's normalized clock. The first pact lights castle windows and the ending adds a beacon. Hidden scenes pause and reduced motion keeps the painting still.
- E43. The note toggles an original eight-bar theme with wind. Each period has its own harmony and tempo. Sound is opt-in, subject to saved mute and browser availability. Entering the game stops the title loop. No audio download or new save field.
- E44. Run npm run test:browser -- --suite title with Playwright installed. For probe-free checks, build with node scripts/build-web.mjs --candidate then run node tests/browser/old-road.mjs. Set RELIQUARY_TITLE_CAPTURE_DIR for screenshots. Isolate packaged output before another build or the platform suite. Also run the dialogue, gait, accessibility and offline suites. Test short landscape, enlarged text and actual phone audio separately.

## Reading and fonts

Use Cormorant Garamond for narrative headings, italic for the motto, DM Sans for prose and controls, and monospace for the page counter. The fixed counter width prevents the Next target from shifting between pages. Test new headings against narrow dialogue panels and long translations.

The four self-hosted WOFF2 files are Latin subsets of the Google Fonts Cormorant Garamond and DM Sans families. Copyright and SIL OFL notices ship under public/licenses. Subset with FontTools pyftsubset, keeping layout features, names, Latin through U+024F, combining marks, Latin Extended Additional, punctuation, currency, arrows and minus sign. Preserve font fallback and offline precaching.

## Phone acceptance

Check the opening with and without a save. Test with Chrome's toolbar shown and collapsed. Tap the note twice, reopen it, open Journeys, return and enter play. Listen for competing tracks. Check the sign, chest, Maren's second page, and a bridge crossing. Do not replace a real journey for a title variation.
