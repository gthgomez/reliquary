import { isElderhallCandidateBuild } from "../../build-flags.ts";
import { fieldControls, changeControl, subscribeControls, FIELD_DEFAULT } from "../field-controls.ts";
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
  const controls = useSyncExternalStore(subscribeControls, fieldControls, () => FIELD_DEFAULT);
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
      {([
        ["closeCamera", "Close camera", "Follow Rowan more closely in Elderhall, the Binding Grove and Briar Road."],
        ["rightHand", "Right-hand movement", "Put directions on the right and actions on the left."],
        ["singleStep", "One step per touch", "Lift your thumb to move once. Slide away to cancel."],
        ["restFrames", "Quiet scenery", "Redraw idle scenes less often. Walking and battles stay at full speed."],
      ] as const).map(([key, title, help]) => key === "closeCamera" && !isElderhallCandidateBuild() ? null : (
        <label key={key}>
          <input type="checkbox" checked={controls[key]}
            aria-labelledby={group + key} aria-describedby={group + key + "-help"}
            onChange={(event) => changeControl(key, event.currentTarget.checked)} />
          <span><span id={group + key}>{title}</span><small id={group + key + "-help"}>{help}</small></span>
        </label>
      ))}
    </section>
  );
}
