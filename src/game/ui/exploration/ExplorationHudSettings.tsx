import { useId, useSyncExternalStore } from "react";
import {
  DEFAULT_EXPLORATION_HUD,
  EXPLORATION_HUD_MODES,
  getExplorationHudPreferences,
  setExplorationHudPreferences,
  subscribeExplorationHudPreferences,
  type ExplorationHudMode,
} from "./hud-preferences.ts";

export function ExplorationHudSettings({ onDismiss }: { onDismiss: () => void }) {
  const group = useId();
  const preferences = useSyncExternalStore(
    subscribeExplorationHudPreferences, getExplorationHudPreferences, () => DEFAULT_EXPLORATION_HUD,
  );
  return (
    <section className="exploration-hud-settings" aria-label="Exploration display" onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onDismiss();
    }}>
      <fieldset>
        <legend>Exploration HUD</legend>
        {(Object.entries(EXPLORATION_HUD_MODES) as [ExplorationHudMode, { label: string; description: string }][]).map(
          ([mode, { label, description }]) => (
            <label key={mode}>
              <input
                type="radio"
                name={group}
                checked={mode === preferences.mode}
                onChange={() => setExplorationHudPreferences({ ...preferences, mode })}
                aria-labelledby={`${group}-${mode}-name`}
                aria-describedby={`${group}-${mode}-description`}
              />
              <span>
                <span id={`${group}-${mode}-name`}>{label}</span>
                <small id={`${group}-${mode}-description`}>{description}</small>
              </span>
            </label>
          ),
        )}
      </fieldset>
      <label>
        <input
          type="checkbox"
          checked={preferences.trackObjective}
          onChange={(event) => setExplorationHudPreferences({ ...preferences, trackObjective: event.currentTarget.checked })}
          aria-labelledby={`${group}-tracking-name`}
          aria-describedby={`${group}-tracking-description`}
        />
        <span>
          <span id={`${group}-tracking-name`}>Track objective</span>
          <small id={`${group}-tracking-description`}>Show the current goal while exploring.</small>
        </span>
      </label>
      <label>
        <input
          type="checkbox"
          checked={preferences.classicController}
          onChange={(event) => setExplorationHudPreferences({ ...preferences, classicController: event.currentTarget.checked })}
          aria-labelledby={`${group}-controller-name`}
          aria-describedby={`${group}-controller-description`}
        />
        <span>
          <span id={`${group}-controller-name`}>Classic controller</span>
          <small id={`${group}-controller-description`}>Use the traditional direction pad and A/B buttons.</small>
        </span>
      </label>
    </section>
  );
}
