import type { KeyboardEvent, ReactNode } from "react";
import type { BattleCommand } from "../../world/encounters.ts";
import type { BattleCommandSlot } from "./battle-commands.ts";
import type { BattleCue } from "./battle-tactics.ts";

const primary: readonly BattleCommand[] = ["Strike", "Skill", "Bind"];
const secondary: readonly BattleCommand[] = ["Item", "Party", "Flee"];
const directions: Record<string, number> = {
  arrowleft: -1, a: -1, arrowright: 1, d: 1, arrowup: -2, w: -2, arrowdown: 2, s: 2,
};

export function BattleCompactCommands({
  more, slots, cue, toggleMore, activate, children,
}: {
  more: boolean;
  slots: readonly BattleCommandSlot[];
  cue?: BattleCue | null;
  toggleMore: () => void;
  activate: (command: BattleCommand) => void;
  children: ReactNode;
}) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const key = event.key.toLowerCase();
    if (key === "escape" && more) {
      event.preventDefault();
      event.stopPropagation();
      toggleMore();
      return;
    }
    if (target instanceof HTMLSelectElement) {
      event.stopPropagation();
      return;
    }
    if (key === "z" && target instanceof HTMLButtonElement) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) target.click();
      return;
    }
    const direction = directions[key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const grid = event.currentTarget;
    const controls = Array.from(grid.querySelectorAll<HTMLElement>("button, select"));
    const from = controls.indexOf(target);
    if (from < 0) return;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").filter((size) => size !== "0px").length;
    if (Math.abs(direction) === 1 && Math.floor(from / columns) !== Math.floor((from + direction) / columns)) return;
    controls[from + (Math.abs(direction) === 2 ? Math.sign(direction) * columns : direction)]?.focus();
  }

  return (
    <div className="battle-compact-grid" role="group" aria-label={more ? "More battle actions" : "Battle commands"}
      onKeyDown={onKeyDown}>
      {(more ? secondary : primary).map((id) => {
        const slot = slots.find((candidate) => candidate.id === id);
        if (!slot) return null;
        const hint = slot.available && cue?.command === id ? cue : null;
        return (
          <button type="button" className="battle-compact-button battle-action"
            key={id} data-command={id} data-cue={hint?.tag}
            aria-label={slot.label}
            aria-disabled={!slot.available}
            aria-description={slot.unavailableReason ?? hint?.line}
            title={slot.unavailableReason ?? hint?.line}
            onClick={() => { if (slot.available) activate(id); }}>
            <span>{slot.label}</span>
            {hint && <small aria-hidden="true" className="battle-compact-cue">{hint.tag}</small>}
          </button>
        );
      })}
      {children}
      <button type="button" className="battle-compact-button" data-compact-more
        aria-expanded={more} onClick={toggleMore}>{more ? "Back" : "More"}</button>
    </div>
  );
}
