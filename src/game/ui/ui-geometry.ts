/** CSS custom property on `.viewport` (unitless px; use as `calc(var(--ui-safe-top-px) * 1px)`). */
export const UI_SAFE_TOP_CSS_VAR = "--ui-safe-top-px";

/** Gap below measured HUD stack before canvas “walk safe” band begins (CSS px). */
export const UI_SAFE_TOP_GAP_PX = 4;

/**
 * Renderer / camera coordination (DOM contract, UI-owned):
 * `.viewport` publishes {@link UI_SAFE_TOP_CSS_VAR} = distance from viewport top to the
 * lowest visible HUD/toast/popover edge plus {@link UI_SAFE_TOP_GAP_PX}. The renderer maps this
 * into canvas space the same way `measureBattleUiReserveCanvas` maps
 * `.battle-controls` (read only; do not move `.battle-controls` / `.game-canvas`).
 *
 * Lifecycle (GameApp.tsx):
 * - Inline default `"0"` on mount.
 * - ResizeObserver on `.top-stack`, `.viewport`, and the visible popover writes updates.
 * - MutationObserver tracks the popover when it mounts or unmounts.
 * - Property removed when stack height is 0.
 * - Recomputed when world HUD visibility, toast, modal, objective, or mode changes.
 */
export function formatUiSafeTopPx(measuredBottomFromViewportTop: number): string {
  return `${Math.max(0, Math.ceil(measuredBottomFromViewportTop + UI_SAFE_TOP_GAP_PX))}`;
}

/** Use one stationary position below the top row while the name could
 * hide Rowan. Return to the normal position once the entire figure clears
 * the text. Work in CSS pixels and leave room for the text shadow. */
export function arrivalClearance(head: number, feet: number, top: number, height: number, available: number): number {
  const gap = 6;
  if (head >= top + height + gap || feet + gap <= top) return 0;
  const lower = height + Math.round(feet - head) + 2 * gap + 1;
  return Math.ceil(Math.max(0, Math.min(lower, available - top - height - gap)));
}

/** At large text sizes Rowan may have to stand between the two lines.
 * Keep each at a fixed edge while moving. If only the place name fits,
 * the lore remains in the live announcement and the scrollable Lantern. */
export function placeArrival(head: number, feet: number, top: number, height: number,
  heading: number, description: number, available: number): { shift: number; separate: number | null } {
  const gap = 6;
  const shift = arrivalClearance(head, feet, top, height, available);
  const end = top + shift + height;
  if (end <= available && (end + gap <= head || top + shift >= feet + gap)) {
    return { shift, separate: 0 };
  }
  if (top + heading + gap <= head && available - description - gap >= feet + gap) {
    return { shift: 0, separate: available - gap - top - height };
  }
  return { shift: arrivalClearance(head, feet, top, heading, available), separate: null };
}

/** Publish the exploration HUD and status stack's bottom edge. */
export function observeUiSafeTop(viewport: HTMLElement, stack: HTMLElement): () => void {
  const apply = () => {
    const vr = viewport.getBoundingClientRect();
    const sr = stack.getBoundingClientRect();
    if (sr.height <= 0) {
      viewport.style.removeProperty(UI_SAFE_TOP_CSS_VAR);
      return;
    }
    viewport.style.setProperty(UI_SAFE_TOP_CSS_VAR, formatUiSafeTopPx(sr.bottom - vr.top));
  };
  const resizeObserver = new ResizeObserver(apply);
  resizeObserver.observe(stack);
  resizeObserver.observe(viewport);
  apply();
  return () => resizeObserver.disconnect();
}
