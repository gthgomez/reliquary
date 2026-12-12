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

/** When Rowan enters from the north, leave the approaching gate and
 * the road below the traveler visible. Keep the text on one of two
 * fixed edges, never chasing the player. Allow for the text shadow. */
export function arrivalClearance(head: number, feet: number, top: number, height: number, available: number): number {
  const gap = 6;
  if (head >= top + height + gap) return 0;
  const lower = available - height - gap;
  if (feet + gap > lower && feet + gap <= top) return 0;
  return Math.max(0, lower - top);
}

/** Keep one size while moving. If the full text cannot clear the
 * player at both edges, show the brief version for the whole notice. */
export function needsBriefNotice(full: number, brief: number, top: number, available: number,
  margin: number, actor: number): boolean {
  // From the top to the lower edge allow room for the two placements,
  // the figure, and three six-pixel gaps (two at the figure, one below).
  return brief > 0 && brief < full && margin < full + 12 && 2 * full + actor + 18 > available - top;
}

/** Use the stage above the painting if the whole notice fits there.
 * The stage already excludes device insets and touch controls. */
export function messageClearance(head: number, feet: number, top: number, height: number, available: number, margin: number): number {
  if (margin >= height + 12) return -top - Math.round((margin + height) / 2);
  return arrivalClearance(head, feet, top, height, available);
}

/** At large text sizes Rowan may have to stand between the two lines.
 * Keep each at a fixed edge while moving. If only the place name fits,
 * the lore remains in the live announcement and the scrollable Lantern.
 * The Classic HUD can fill the upper half at 200% text. When even the
 * heading cannot fit, keep the live status and existing labels in the HUD. */
export function placeArrival(head: number, feet: number, top: number, height: number,
  heading: number, description: number, available: number, namedInHud = false, clearCenter = false,
): { shift: number | null; separate: number | null } {
  const gap = 6;
  const fits = (offset: number, size: number) => top + offset + size <= available
    && (top + offset + size + gap <= head || top + offset >= feet + gap);
  // When the center is occupied, put the story at the lower edge
  // while both lines still fit. Keep Rowan clear as the player moves.
  if (clearCenter && available - description - gap >= Math.max(top, feet + gap)
      && (namedInHud || top + heading + gap <= head)) {
    return { shift: namedInHud ? null : 0, separate: available - gap - top - height };
  }
  // Classic and Compact already show the name. Use the space below
  // the HUD for the story instead of showing a second heading.
  if (namedInHud) {
    const lore = arrivalClearance(head, feet, top, description, available);
    return { shift: null, separate: fits(lore, description) ? lore - (height - description) : null };
  }
  const shift = arrivalClearance(head, feet, top, height, available);
  if (fits(shift, height)) {
    return { shift, separate: 0 };
  }
  if (top + heading + gap <= head && available - description - gap >= feet + gap) {
    return { shift: 0, separate: available - gap - top - height };
  }
  const title = arrivalClearance(head, feet, top, heading, available);
  return { shift: fits(title, heading) ? title : null, separate: null };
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
