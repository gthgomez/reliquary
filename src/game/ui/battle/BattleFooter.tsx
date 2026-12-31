import type { BattleSpeed } from "../../types.ts";

export type BattleFooterProps = {
  message: string;
  recapOpen: boolean;
  canGoBack: boolean;
  onToggleRecap: () => void;
  speed: BattleSpeed;
  onSpeedChange: (speed: BattleSpeed) => void;
  onSkip?: () => void;
};

export function BattleFooter({ message, recapOpen, canGoBack, onToggleRecap, speed, onSpeedChange, onSkip }: BattleFooterProps) {
  return (
    <footer className="battle-footer">
      <p className="battle-footer-message" aria-live="polite" aria-atomic="true">
        <span className="battle-log-text">{message}</span>
      </p>
      <div className="battle-footer-hints">
        {onSkip && <button type="button" className="battle-details-toggle battle-skip" aria-label="Skip motion" onClick={onSkip}>Skip</button>}
        <label className="battle-speed-control">
          <span className="battle-speed-label">Pace</span>
          <select aria-label="Battle animation speed" value={speed} onChange={(event) => onSpeedChange(event.target.value as BattleSpeed)}>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
            <option value="instant">Instant</option>
          </select>
        </label>
        <span className="battle-key-hints" aria-hidden>
          <kbd>Enter</kbd> Confirm{" "}
          {canGoBack ? <><kbd>Esc</kbd> Back{" "}</> : null}
          <kbd>H</kbd> Log
        </span>
        <button
          type="button"
          className={`battle-details-toggle${recapOpen ? " is-open" : ""}`}
          aria-expanded={recapOpen}
          aria-controls="battle-recap-panel"
          onClick={onToggleRecap}
          aria-label="Battle log"
        >
          Log
        </button>
      </div>
    </footer>
  );
}
