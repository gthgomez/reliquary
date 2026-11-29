import { useEffect, useState } from "react";

export function useKeyboardInteractionHint(): boolean {
  const [keyboard, setKeyboard] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(pointer: fine) and (hover: hover)").matches === true);
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      setKeyboard(event.pointerType === "mouse");
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.altKey && !event.ctrlKey && !event.metaKey && event.key.length > 0 &&
          !["Alt", "Control", "Meta", "Shift"].includes(event.key)) setKeyboard(true);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);
  return keyboard;
}
