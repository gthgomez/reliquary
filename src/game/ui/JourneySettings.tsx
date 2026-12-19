import type { ReliquaryGame } from "../engine";
import { getMovementMultiplier } from "../systems/chronicle.ts";
import type { BattleSpeed, Snapshot } from "../types";
import { OfflineMenuStatus, SaveRecoveryStatus } from "./AppStatus";
import { ExplorationHudSettings } from "./exploration/ExplorationHudSettings";
import { OverlayPanel } from "./OverlayPanel";

export function JourneySettings({ game, snap, onImportActivate }: {
  game: ReliquaryGame;
  snap: Snapshot;
  onImportActivate?: () => void;
}) {
  const share = snap.flags.party_exp_share !== false;
  const haste = Boolean(snap.flags.traversal_haste);
  const movement = getMovementMultiplier(snap.chronicle);
  const canShareExperience = game.canSharePartyExperience();

  return (
    <OverlayPanel
      title="Journey settings"
      className="journey-settings"
      onClose={game.cancel}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) game.cancel();
      }}
    >
      <section aria-labelledby="journey-display-heading" className="journey-settings-section">
        <h3 id="journey-display-heading">Display &amp; controls</h3>
        <ExplorationHudSettings onDismiss={game.cancel} />
      </section>
      <section aria-labelledby="journey-audio-heading" className="journey-settings-section">
        <h3 id="journey-audio-heading">Audio</h3>
        <button type="button" className="journey-setting-row" aria-pressed={!snap.soundOff} onClick={() => game.toggleGameSound()}>
          <strong>Game sound</strong>
          <small>{snap.soundOff ? "Off" : "On"}</small>
        </button>
      </section>
      <section aria-labelledby="journey-gameplay-heading" className="journey-settings-section">
        <h3 id="journey-gameplay-heading">Gameplay</h3>
        <label className="rq-inline-select journey-speed">
          <span>Battle animation speed</span>
          <select value={snap.battleSpeed} onChange={(event) => game.setBattleSpeed(event.currentTarget.value as BattleSpeed)}>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
            <option value="instant">Instant</option>
          </select>
        </label>
        <button type="button" className="journey-setting-row" aria-pressed={haste} onClick={() => game.setJourneyPreference("traversal_haste", !haste)}>
          <strong>Travel pace</strong>
          <small>{haste ? "Earned pace" : "Standard pace"} · ×{movement.toFixed(2)} earned</small>
        </button>
        <button
          type="button"
          className="journey-setting-row"
          aria-pressed={share}
          disabled={!canShareExperience}
          onClick={() => game.setJourneyPreference("party_exp_share", !share)}
        >
          <strong>Party EXP sharing</strong>
          <small>{canShareExperience
            ? (share ? "On · Living reserves earn 30% EXP plus catch-up" : "Off · Participants earn EXP")
            : "Bind another companion to share EXP"}</small>
        </button>
        {snap.journeySeed !== null ? <p className="sheet-sub">Encounter seed {snap.journeySeed.toLocaleString()}</p> : null}
      </section>
      <SaveRecoveryStatus game={game} snap={snap} onImport={() => {
        // Activation must stay in the native click (including keyboard activation) for Safari.
        onImportActivate?.();
        game.requestImport();
      }} />
      <OfflineMenuStatus game={game} title="Offline & updates" />
    </OverlayPanel>
  );
}
