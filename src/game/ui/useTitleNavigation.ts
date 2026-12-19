import { useEffect, useRef } from "react";

/** Keep the native focus target and the painted selection in sync. Only a
 * native button activation may enter play or open Journeys. */
export function useTitleNavigation(inDialog: boolean) {
  const title = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = title.current;
    if (!root || inDialog) return;
    const menu = root.querySelector<HTMLElement>(".title-actions");
    if (!menu) return;

    const move = (direction: number, wrap = false) => {
      const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>("button:enabled"));
      if (!buttons.length) return;
      const current = Math.max(0, buttons.findIndex(button => button === document.activeElement));
      const next = current + direction;
      buttons[wrap ? (next + buttons.length) % buttons.length : next]?.focus({ preventScroll: !wrap });
    };

    const key = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      if (event.target !== document.body && !(event.target instanceof Element &&
        (menu.contains(event.target) || event.target.matches("canvas.game-canvas")))) return;
      event.preventDefault();
      event.stopPropagation();
      move(event.key === "ArrowDown" ? 1 : -1, true);
    };
    const hover = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && !event.buttons && event.target instanceof HTMLButtonElement &&
        event.target !== document.activeElement) event.target.focus({ preventScroll: true });
    };

    // In zoomed or short views scrolling the actual page takes priority.
    const fits = () => root.scrollHeight <= root.clientHeight + 1;
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || !fits() || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      move(Math.sign(event.deltaY));
    };
    let start: Touch | null = null;
    const begin = (event: TouchEvent) => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    };
    const cancel = () => { start = null; };
    const end = (event: TouchEvent) => {
      const from = start;
      start = null;
      if (!from || !event.changedTouches.length) return;
      const to = event.changedTouches[0];
      // Android can redirect a near miss onto the nearest button and even
      // rewrite the subsequent click coordinates. Check the original touch.
      const target = event.target instanceof Element ? event.target.closest("button") : null;
      if (target && root.contains(target)) {
        const box = target.getBoundingClientRect();
        const inside = (point: Touch) => point.clientX >= box.left && point.clientX < box.right &&
          point.clientY >= box.top && point.clientY < box.bottom;
        if ((!inside(from) || !inside(to)) && event.cancelable) event.preventDefault();
      }
      if (!fits()) return;
      const dy = from.clientY - to.clientY;
      if (Math.abs(dy) >= 32 && Math.abs(dy) > Math.abs(from.clientX - to.clientX)) {
        if (event.cancelable) event.preventDefault();
        move(Math.sign(dy));
      }
    };
    window.addEventListener("keydown", key, true);
    menu.addEventListener("pointermove", hover);
    root.addEventListener("wheel", wheel, { passive: true });
    root.addEventListener("touchstart", begin, { passive: true });
    root.addEventListener("touchcancel", cancel);
    root.addEventListener("touchend", end, { passive: false });
    return () => {
      window.removeEventListener("keydown", key, true);
      menu.removeEventListener("pointermove", hover);
      root.removeEventListener("wheel", wheel);
      root.removeEventListener("touchstart", begin);
      root.removeEventListener("touchcancel", cancel);
      root.removeEventListener("touchend", end);
    };
  }, [inDialog]);
  return title;
}
