# Briar Road battle HUD

The candidate presents the compact HUD for wild Gutterrat battles on Briar Road when Emberkit is in the party. The compact layout persists through party switches. Actions use the existing battle session and command identities. Older routes keep their existing HUD.

| P6 task | Change | Evidence |
| --- | --- | --- |
| 01. Primary commands | Strike, Skills, Bind and More form one compact group. | Exact labels checked on the real candidate. |
| 02. Secondary commands | More replaces the group with Pack, Party, Flee, Log, Pace and Back. | Hit targets and order checked at five sizes and both text scales. |
| 03. Fast basic attack | Strike invokes the engine command directly. | Existing duel regression exercises Cinder, Nip, Strike and victory. |
| 04. Skill choice | The compact entry leads to the existing skills list and action information. | Arrow and Z enter the skills submenu. Back returns to commands. |
| 05. Binding choice | Bind remains primary and keeps sigil selection and confirmation. | Common fails, Nip lands and Thorn joins in the browser scenario. |
| 06. Pack | Pack preserves engine item availability and effects. | Browser enters the actual item submenu and returns. |
| 07. Party | Party leads to the existing switch list. Forced replacement stays under battle session control. | Browser enters and backs out of Party. Forced switch coverage remains in existing HUD tests. |
| 08. Safe Flee | Flee opens the original confirmation with initial focus on Stay. | Stay cancels and returns focus to Flee. |
| 09. History | Log moves into More. H still opens the full history. | Encounter history is readable and Escape returns focus to Log. |
| 10. Playback speed | The native select moves into More and uses the existing preference. | Fast takes effect in the HUD. Escape closes More from the select. |
| 11. Quiet introduction | The opening suppresses plates and commands and exposes a standalone Skip button. | Browser verifies a clear opening, focus and Enter skip. |
| 12. Responsive layout | Action rows wrap according to available CSS width and text size. | Chromium uses 915 × 412, 800 × 360, 412 × 915, 360 × 800 and 1280 × 720 at 100% and 200%. |
| 13. Keyboard navigation | Arrows and movement keys follow the visible grid. Tab remains native and Z activates the focused button. | Strike → Skills via Right and Z. Dialog and selector focus are checked. |
| 14. Touch controls | Commands and combatant buttons have 48 CSS pixel minimum targets. | Bounding boxes and hit tests run on primary and secondary commands in all ten layouts. |
| 15. Compact status | Both HP bars, player MP, enemy intent and conditions remain visible. | Status details open from the card and keep experience and fuller statistics accessible. |
| 16. Feedback | A live one-line caption accompanies idle commands. Animation still uses its existing result caption and skip control. | Status boxes and dock are measured at each size, and binding outcomes use the real reward panel. |

## Reproduce

Run a candidate build, then execute the test against the static output using an installed Chromium.

```sh
RELIQUARY_ELDERHALL_CANDIDATE=1 VITE_ELDERHALL_CANDIDATE=1 node scripts/build-web.mjs --candidate
RELIQUARY_QA_CHANNEL=chromium node tests/browser/battle-compact-hud.mjs
```

At 915 × 412 and 100% text, the default two status cards and command dock occupied about 14% of screen area in Chromium. The same measurement was 36.3% before the compact layout. The browser test uses an encounter-ready local save and walks into battle through normal game controls. Its seeded random outcomes allow repeatable input checks. Browser touch emulation and enlarged text do not establish usability or sustained performance on a physical S25 Ultra.
