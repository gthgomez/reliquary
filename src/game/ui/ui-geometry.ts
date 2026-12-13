import type { NoticeActor } from "../engine.ts";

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
 * - ResizeObserver on the stack and viewport. In Immersive also watch
 *   the stage and each control that can sit outside the painting.
 * - Transient field messages clear the actor independently.
 * - Property removed when stack height is 0.
 * - Recomputed when world HUD visibility, modal, objective, or mode changes.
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

/** Fixed stops on the carpet let Rowan walk toward Cael without
 * dragging the text along. If even the title covers the Warden,
 * try moving the pair together. Otherwise move only the story. */
export function hallStory(people: readonly NoticeActor[], origin: number, painted: number,
  available: number, after: number, head: number, feet: number, size: number, planned: number, heading = 0): number {
  const gap = 6;
  const occupied = (y: number, height: number) => people.some(p =>
    origin + (p.y + p.h) * painted > y - gap && origin + p.y * painted < y + height + gap);
  if (!occupied(planned, heading || size)) return planned;
  // The two-line portrait story can brush Cael's boots when centered.
  // Try its top edge on the midline before the lower stop.
  const stops = [Math.round((available - size) / 2), Math.round(available / 2), available - size - gap];
  if (heading) stops.unshift(Math.round((available - size) / 3));
  for (const y of stops) {
    if (y < after + gap || y + size + gap > available) continue;
    if ((y + size + gap <= head || y >= feet + gap) && !occupied(y, size)) return y;
  }
  return planned;
}

/** A northern view of the Grove can put both outside companions under
 * the lower caption. Use the clearing between them and the traveler.
 * Keep the center fixed while walking. The heading may sit above Rowan
 * or just below his feet. All inputs except the actors are in CSS px. */
export function pactGap(people: readonly NoticeActor[], origin: number, painted: number, available: number,
  after: number, size: number, planned: number): number | null {
  const gap = 5;
  if (!people.length || !people.some(p => origin + (p.y + p.h) * painted > planned - gap
    && origin + p.y * painted < planned + size + gap)) return null;
  const middle = Math.round((available - size) / 2);
  if (middle < after + gap || people.some(p => origin + p.y * painted < middle + size + gap)) return null;
  return middle;
}

/** When the centered receipt covers someone, try the two fixed
 * positions just below the thumb controls. These offsets are measured
 * from the center of the drawn canvas. Leave either side inset by 12px. */
export function receiptOffset(people: readonly NoticeActor[], top: number, height: number, width: number,
  drawnWidth: number, drawnHeight: number, leftRoom: number, rightRoom: number): number {
  if (!people.length) return 0;
  const free = (dx: number) => people.every(person => {
    const x = (person.x - .5) * drawnWidth;
    const y = person.y * drawnHeight;
    return y >= top + height + 3 || y + person.h * drawnHeight <= top - 3
      || x >= dx + width / 2 + 3 || x + person.w * drawnWidth <= dx - width / 2 - 3;
  });
  if (free(0)) return 0;
  const left = Math.ceil(12 + width / 2 - leftRoom);
  if (left < 0 && free(left)) return left;
  const right = Math.floor(rightRoom - width / 2 - 12);
  return right > 0 && free(right) ? right : 0;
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
  // At the northern edge the traveler can occupy the title line.
  // Keep the story at the bottom and the name in the upper half,
  // below the last position that can block the first line.
  if (clearCenter && !namedInHud) {
    const shift = Math.ceil(heading + (feet - head)) + 2 * gap;
    if (top + shift >= feet + gap && top + shift + heading <= available / 2 - gap
        && top + shift + heading + gap <= available - description - gap) {
      return { shift, separate: available - gap - top - height - shift };
    }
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

/** The Lantern and pinned Objective can sit in separate thumb rails.
 * Reserve only the space used by controls that extend over the painting.
 * With the full HUD, measure the stack as one block. */
export function observeUiSafeTop(viewport: HTMLElement, stack: HTMLElement, ...controls: HTMLElement[]): () => void {
  const apply = () => {
    const vr = viewport.getBoundingClientRect();
    if (controls.length) {
      let bottom = 0;
      for (const control of controls) {
        const rect = control.getBoundingClientRect();
        if (rect.height > 0 && rect.left < vr.right && rect.right > vr.left) {
          bottom = Math.max(bottom, rect.bottom - vr.top);
        }
      }
      viewport.style.setProperty(UI_SAFE_TOP_CSS_VAR, bottom ? formatUiSafeTopPx(bottom) : "0");
      return;
    }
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
  for (const control of controls) resizeObserver.observe(control);
  if (controls.length && viewport.parentElement) resizeObserver.observe(viewport.parentElement);
  apply();
  return () => resizeObserver.disconnect();
}
