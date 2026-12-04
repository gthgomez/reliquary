import { useState } from "react";
import { MAX_JOURNEY_SEED_VALUE } from "../../world/journey-seed.ts";
import type { JourneySlotId, JourneySlotSummary } from "../../systems/journeys.ts";
import "./journey-slots.css";

export function JourneySlotsPanel({
  slots,
  selectedSlotId,
  onSelect,
  onContinue,
  onExport,
  onStartFresh,
  carryPreview,
  pending = false,
}: {
  slots: readonly JourneySlotSummary[];
  pending?: boolean;
  selectedSlotId: JourneySlotId;
  onSelect: (slotId: JourneySlotId) => void;
  onContinue: (slotId: JourneySlotId) => void;
  onExport: (slotId: JourneySlotId, archived: boolean) => void;
  onStartFresh: (slotId: JourneySlotId, carryChronicle: boolean, seed?: number) => void;
  /** Present only when the shell has an explicit, validated Chronicle source to copy. */
  carryPreview?: { title: string; detail: string } | null;
}) {
  const [carryChronicle, setCarryChronicle] = useState(false);
  const [seedValue, setSeedValue] = useState("");
  const seed = seedValue.trim() === "" ? undefined : Number(seedValue);
  const validSeed = seed === undefined || (/^\d+$/.test(seedValue.trim()) && Number.isSafeInteger(seed) && seed <= MAX_JOURNEY_SEED_VALUE);
  const selected = slots.find((slot) => slot.id === selectedSlotId) ?? slots[0];
  const canContinue = selected?.state === "occupied";
  const canStart = selected?.state === "empty";

  return (
    <section className="journey-slots" aria-labelledby="journey-slots-heading">
      <header className="journey-slots-header">
        <div>
          <h2 id="journey-slots-heading">Journeys</h2>
        </div>
      </header>

      <div className="journey-slot-list" role="radiogroup" aria-label="Choose a journey slot">
        {slots.map((slot) => {
          const selectedRow = selected?.id === slot.id;
          const detail = slot.state === "occupied"
            ? `${slot.mapName ?? "Unknown location"}${slot.partyNames?.length ? ` · ${slot.partyNames.join(", ")}` : ""}`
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
              tabIndex={selectedRow ? 0 : -1}
              disabled={pending}
              onKeyDown={(event) => {
                const delta = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 :
                  event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
                if (!delta) return;
                event.preventDefault();
                const index = slots.indexOf(slot);
                const nextIndex = (index + delta + slots.length) % slots.length;
                const next = slots[nextIndex];
                if (next) {
                  onSelect(next.id);
                  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("[role=radio]")[nextIndex]?.focus();
                }
              }}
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
          <input type="checkbox" disabled={pending} checked={carryChronicle} onChange={(event) => setCarryChronicle(event.target.checked)} />
          <span><strong>Carry Chronicle</strong><small>{carryPreview.title} · {carryPreview.detail}. The source journey stays unchanged.</small></span>
        </label>
      ) : null}

      {canStart ? <details className="journey-seed">
        <summary>Seeded wildlife</summary>
        <label>Encounter seed
          <input inputMode="numeric" autoComplete="off" value={seedValue} disabled={pending}
            aria-invalid={!validSeed} onChange={(event) => setSeedValue(event.target.value)} />
        </label>
        <small>{validSeed ? "Use the same seed and route to repeat wild encounters." : `Enter a whole number from 0 to ${MAX_JOURNEY_SEED_VALUE}.`}</small>
      </details> : null}
      <div className="journey-slot-actions">
        {canContinue ? (
          <button className="btn-primary" type="button" disabled={pending} onClick={() => onContinue(selected!.id)}>Continue {selected!.label}</button>
        ) : canStart ? (
          <button className="btn-primary" type="button" disabled={pending || !validSeed} onClick={() => onStartFresh(selected!.id, Boolean(carryPreview && carryChronicle), seed)}>Begin {selected!.label}</button>
        ) : (
          <p role="status">{selected?.state === "locked" ? "This journey is active in another session." : "This slot is preserved and cannot be opened by this version."}</p>
        )}
        {selected?.newerSave ? <button className="btn-ghost" type="button" disabled={pending} onClick={() => onExport(selected.id, false)}>Export newer save</button> : null}
        {selected?.archivedSave ? <button className="btn-ghost" type="button" disabled={pending} onClick={() => onExport(selected.id, true)}>Export archived save</button> : null}
      </div>
    </section>
  );
}
