import type { BattleCommand } from "../../world/encounters.ts";
import { ItemPicture } from "../components/Illustration.tsx";
import { BattleCommandIcon } from "./BattleIcons.tsx";
import type { BattleCue } from "./battle-tactics.ts";
import type { BattleCommandSlot } from "./battle-commands.ts";

export type BattleActionGridProps = {
  slots: readonly BattleCommandSlot[];
  selected: BattleCommand;
  /** True while an animation resolves: every slot is inert. */
  locked?: boolean;
  cue?: BattleCue | null;
  onFocusCommand: (command: BattleCommand) => void;
  onActivateCommand: (command: BattleCommand) => void;
};

export function BattleActionGrid({
  slots,
  selected,
  locked = false,
  cue,
  onFocusCommand,
  onActivateCommand,
}: BattleActionGridProps) {
  return (
    <div className="battle-action-grid" role="group" aria-label="Battle commands">
      {slots.map((slot) => {
        const inert = locked || !slot.available;
        const isSelected = slot.id === selected;
        const hint = !inert && cue?.command === slot.id ? cue : null;
        return (
          <button
            key={slot.id}
            type="button"
            data-command={slot.id}
            data-cue={hint?.tag}
            aria-description={hint?.line}
            title={hint?.line}
            className={`battle-action${isSelected ? " is-selected" : ""}${inert ? " is-inert" : ""}`}
            aria-pressed={isSelected}
            aria-disabled={inert}
            aria-label={slot.unavailableReason ? `${slot.label}. ${slot.unavailableReason}` : slot.label}
            tabIndex={isSelected ? 0 : -1}
            onPointerEnter={(event) => {
              // A synthetic mouse hover after a touch can be reported at the
              // last tap point; it must not silently retarget the command.
              if (event.pointerType === "touch") return;
              onFocusCommand(slot.id);
            }}
            onFocus={() => onFocusCommand(slot.id)}
            onClick={() => {
              if (inert) return;
              onActivateCommand(slot.id);
            }}
          >
            {hint ? <small className="battle-action-cue" aria-hidden>{hint.tag}</small> :
            <span className="battle-action-icon" aria-hidden>
              <ItemPicture id={slot.id === "Item" ? "satchel" : slot.id.toLowerCase()}>
                <BattleCommandIcon command={slot.id} size={30} />
              </ItemPicture>
            </span>}
            <span className="battle-action-label">{slot.label}</span>
            {!slot.available ? <span className="battle-action-lock" aria-hidden /> : null}
          </button>
        );
      })}
    </div>
  );
}
