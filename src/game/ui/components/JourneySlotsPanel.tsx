import { useState } from "react";
import type { JourneySlotId, JourneySlotSummary } from "../../systems/journeys.ts";
import "./journey-slots.css";

export function JourneySlotsPanel({
  slots,
  selectedSlotId,
  onSelect,
  onContinue,
  onStartFresh,
  carryPreview,
}: {
  slots: readonly JourneySlotSummary[];
  selectedSlotId: JourneySlotId;
  onSelect: (slotId: JourneySlotId) => void;
  onContinue: (slotId: JourneySlotId) => void;
  onStartFresh: (slotId: JourneySlotId, carryChronicle: boolean) => void;
  /** Present only when the shell has an explicit, validated Chronicle source to copy. */
  carryPreview?: { title: string; detail: string } | null;
}) {
  const [carryChronicle, setCarryChronicle] = useState(false);
  const selected = slots.find((slot) => slot.id === selectedSlotId) ?? slots[0];
  const canContinue = selected?.state === "occupied";
  const canStart = selected?.state === "empty";

  return (
    <section className="journey-slots" aria-labelledby="journey-slots-heading">
      <header className="journey-slots-header">
        <div>
          <h2 id="journey-slots-heading">Journeys</h2>
          <p>Choose a saved journey to continue, or begin in an empty slot.</p>
        </div>
        <span className="journey-slots-mark" aria-hidden="true">✧</span>
      </header>

      <div className="journey-slot-list" role="radiogroup" aria-label="Choose a journey slot">
        {slots.map((slot) => {
          const selectedRow = selected?.id === slot.id;
          const canOpen = slot.state === "occupied";
          const detail = slot.state === "occupied"
            ? `${slot.playerName ?? "Wanderer"} · ${slot.mapName ?? "Unknown location"}${slot.partyNames?.length ? ` · ${slot.partyNames.join(", ")}` : ""}`
            : slot.state === "empty" ? "Empty slot · safe for a new journey"
              : slot.state === "forward" ? "Written by a newer game version · preserved"
                : slot.state === "locked" ? "In use by another game session"
                  : "Save could not be read · preserved";
          return (
            <button
              className={`journey-slot${selectedRow ? " is-selected" : ""}${slot.state !== "occupied" && slot.state !== "empty" ? " is-unavailable" : ""}`}
              key={slot.id}
              type="button"
              role="radio"
              aria-checked={selectedRow}
              onClick={() => onSelect(slot.id)}
              aria-label={`${slot.label}. ${detail}`}
            >
              <span className="journey-slot-mark" aria-hidden="true">{slot.state === "occupied" ? "◈" : slot.state === "empty" ? "＋" : "⌑"}</span>
              <span className="journey-slot-copy">
                <strong>{slot.label}{slot.playerName ? ` · ${slot.playerName}` : ""}</strong>
                <span>{detail}</span>
              </span>
              {slot.playTime !== undefined ? <span className="journey-slot-time">{Math.floor(slot.playTime / 60)} min</span> : null}
            </button>
          );
        })}
      </div>

      {carryPreview && canStart ? (
        <label className="journey-carry-option">
          <input type="checkbox" checked={carryChronicle} onChange={(event) => setCarryChronicle(event.target.checked)} />
          <span><strong>Carry Chronicle</strong><small>{carryPreview.title} · {carryPreview.detail}. The source journey stays unchanged.</small></span>
        </label>
      ) : null}

      <div className="journey-slot-actions">
        {canContinue ? (
          <button className="btn-primary" type="button" onClick={() => onContinue(selected!.id)}>Continue {selected!.label}</button>
        ) : canStart ? (
          <button className="btn-primary" type="button" onClick={() => onStartFresh(selected!.id, Boolean(carryPreview && carryChronicle))}>Begin {selected!.label}</button>
        ) : (
          <p role="status">{selected?.state === "locked" ? "This journey is active in another session." : "This slot is preserved and cannot be opened by this version."}</p>
        )}
      </div>
    </section>
  );
}
