import type { WorldInteraction } from "../types.ts";
import { useKeyboardInteractionHint } from "./interaction-input";

export function InteractionPrompt({ interaction, visible, onActivate }: {
  interaction: WorldInteraction | null;
  visible: boolean;
  onActivate: (key: string) => void;
}) {
  const keyboard = useKeyboardInteractionHint();
  if (!visible || !interaction) return null;
  return (
    <button type="button" className="world-interaction-hint"
      aria-label={interaction.label} aria-keyshortcuts="Z Enter"
      onPointerDown={(event) => event.preventDefault()}
      onClick={() => onActivate(interaction.key)}>
      {interaction.label}
      {keyboard ? <kbd aria-hidden="true">Z</kbd> : null}
    </button>
  );
}
