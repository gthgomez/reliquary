# Shared render ↔ HUD interface

Renderer-owned hooks for the parallel UI agent (`cursor/compact-battle-hud-93fe`). **Do not** duplicate layout math in CSS for canvas-aligned regions.

## Current exploration contract

[Immersive](IMMERSIVE_EXPLORATION.md) is the default. The one Menu affordance
and optional persistent HUD may participate in safe framing. Arrival titles and
contextual notices overlay the stage independently of this metric. Their
appearance and expiry leave the canvas unchanged. The notes below record the
earlier shared HUD and toast implementation.

## Historical world and battle HUD metric

On `.viewport`:

- **`--ui-safe-top-px`** (CSS px): distance from **viewport top** to **`.top-stack` bottom + 4px** (`UI_SAFE_TOP_GAP_PX` in `src/game/ui/ui-geometry.ts`).
- Updated via `ResizeObserver` in `GameApp` on the UI branch.

Renderer reads this in **`readUiSafeTopCanvas`** (`src/game/render/ui-safe-top.ts`), mapping into canvas space. **`0` is a valid published value** (e.g. battle mode / empty stack) and must not trigger DOM fallback. If the property is **unset** (`""` after removal), use **`measureTopStackBottomCanvas`** (+4px gap).

World camera relief uses **`readUiSafeTopCanvas` only** (not a parallel stack query in engine).

## Battle anchors vs cosmetic motion

| Concept | Meaning |
| --- | --- |
| **`spriteAnchors`** | Layout boxes from `computeBattleLayout(..., { stableReserve: true })` — **constant for the encounter** (not menu height, not idle phase). |
| **`cosmeticOffset`** | Per-frame idle/strike draw delta (`player` full idle; `foe` `dy * 0.35`, `dx` when foe attacks). Screenshots show **anchor + cosmetic**. |

**Historical note (c187385):** battle sprites used **`measureBattleUiReserveCanvas` per frame**, so menu height changes moved layout — independent of any later idle animation work.

## QA reports (`window.__battleStageReport`, `window.__worldCameraReport`)

Published **only** when `import.meta.env.VITE_RELIQUARY_BROWSER_TEST === "1"` (`render-report-gate.ts`, same gate as economy probes). Production bundles must not mutate these globals.

Browser evidence: `node scripts/build-web-test.mjs` then `node scripts/battle-stage-browser.mjs`.

## UI agent scope

Objective expand/collapse, currency/Menu shift, fade/scrim/hysteresis, forced-switch copy, Gust MP label, party row density — DOM only.

## Renderer scope

Stable battle reserve, Nip/Gust cosmetic timing (combat resolves before `phase: "anim"`), world `camY` relief.

## Fallback when hooks are missing

- Battle layout: `stableBattleUiReserveTop` + `computeBattleLayout(..., { stableReserve: true })`.
- World camera: no inset adjustment when `readUiSafeTopCanvas` returns `source: null`.
