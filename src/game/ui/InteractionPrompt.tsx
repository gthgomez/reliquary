import type { WorldInteraction } from "../types.ts";
import { useKeyboardInteractionHint } from "./interaction-input";

export function InteractionPrompt({ interaction, visible, classic, onActivate }: {
  interaction: WorldInteraction | null;
  visible: boolean;
  classic: boolean;
  onActivate: (key: string) => void;
}) {
  const keyboard = useKeyboardInteractionHint();
  if (!visible || !interaction) return null;
  return (
    <>
      <button key={interaction.key} type="button" className="world-interaction-hint"
        aria-label={interaction.label} aria-keyshortcuts="Z Enter"
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => onActivate(interaction.key)}>
        {interaction.label}
        {keyboard ? <kbd aria-hidden="true">Z</kbd> : null}
      </button>
      {classic && <span className="world-interaction-hint world-interaction-caption" aria-hidden="true">{interaction.label}</span>}
    </>
  );
}
