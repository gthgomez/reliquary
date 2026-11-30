import type { MouseEvent, RefObject } from "react";
import { currentStats } from "../../content.ts";
import { objectivePreview } from "../../systems/objective.ts";
import type { Snapshot } from "../../types.ts";
import { isNight } from "../../world/world-time.ts";
import type { ExplorationHudPreferences } from "./hud-preferences.ts";
import { formatCombatNumber } from "../ui-chrome.ts";
import { companionHealthCondition } from "./companion-health.ts";
import { LanternIcon } from "../LanternArt.tsx";
import "./exploration-hud.css";

export function ExplorationHud({
  snap, mapId, preferences, onMenu, onObjectiveMenu, onHudFocus, menuButtonRef, dormant,
}: {
  snap: Snapshot;
  mapId: string;
  preferences: ExplorationHudPreferences;
  onMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  onObjectiveMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  onHudFocus: (button: HTMLButtonElement) => void;
  menuButtonRef: RefObject<HTMLButtonElement | null>;
  dormant: boolean;
}) {
  const { mode, trackObjective } = preferences;
  const classic = mode === "classic";
  const showLocation = mode !== "immersive";
  const tracked = trackObjective && Boolean(snap.objective);
  const night = mapId === "elderhall" && isNight(snap.worldMinutes);
  const preview = tracked ? objectivePreview(snap.flags, mapId) : "";
  const lead = showLocation ? snap.party[0] : undefined;
  const stats = lead ? currentStats(lead) : null;
  const health = lead && stats ? companionHealthCondition(lead.hp, stats.hp) : null;
  const critical = health === "critical";
  const fainted = health === "fainted";
  const showHealth = classic || critical || fainted;
  const hpPercent = stats && lead ? Math.round(Math.min(1, Math.max(0, lead.hp / stats.hp)) * 100) : 0;

  return (
    <div className={`hud exploration-hud${dormant ? " hud-dormant" : ""}`} data-hud-mode={mode} aria-hidden={dormant} inert={dormant}>
      <div className="hud-row">
        {showLocation || tracked ? (
          <div className="hud-chip hud-chip-grow">
            {showLocation ? (
              <div className="hud-location">
                <div className="hud-location-copy">
                  <span className="hud-place">{snap.mapName}</span>
                  {night ? <span role="img" className="hud-watch" aria-label="Night watch">☾</span> : null}
                  {classic && !night ? <>
                    <span className="hud-region-sep" aria-hidden="true">·</span>
                    <span className="hud-muted hud-region">{snap.region}</span>
                  </> : null}
                </div>
              </div>
            ) : null}
            {tracked ? (
              <div className="hud-objective-slot">
                <button
                  type="button"
                  className="hud-objective-btn"
                  aria-haspopup="dialog"
                  aria-label={`Objective: ${preview}. Open full directions in Lantern`}
                  onFocus={(event) => onHudFocus(event.currentTarget)}
                  onClick={onObjectiveMenu}
                >
                  <span className="hud-objective-label">Objective</span>
                  <span className="hud-objective-preview">{preview}</span>
                  <span className="hud-objective-chevron" aria-hidden="true">↗</span>
                </button>
              </div>
            ) : null}
            {showHealth ? (
              <div className="hud-stats">
                {classic ? <span className="hud-gold" aria-label={`${snap.gold} Crowns`}>
                  <span className="hud-coin" aria-hidden="true">◉</span> {formatCombatNumber(snap.gold)} cr
                </span> : null}
                {lead && stats ? (
                  <span
                    className={`hud-muted hud-companion${critical ? " hud-companion-critical" : ""}${fainted ? " hud-companion-fainted" : ""}`}
                    aria-label={`Lead companion ${lead.nickname}, health ${lead.hp} of ${stats.hp}${fainted ? ", fainted" : critical ? ", critically wounded" : ""}`}
                  >
                    {classic ? <span className="hud-companion-name">{lead.nickname}</span> : null}
                    <span className="hud-companion-hp">{classic
                      ? `${formatCombatNumber(lead.hp)}/${formatCombatNumber(stats.hp)} HP`
                      : fainted ? "Lead fainted" : "Lead HP low"}</span>
                    {critical ? <span className="hud-companion-alert" aria-hidden="true">!</span> : null}
                    {classic ? <span className="hud-companion-meter" aria-hidden="true"><span style={{ width: `${hpPercent}%` }} /></span> : null}
                  </span>
                ) : <span className="hud-muted hud-companion">No pact yet</span>}
              </div>
            ) : null}
          </div>
        ) : null}
        <button
          type="button"
          className="hud-menu"
          ref={menuButtonRef}
          onFocus={(event) => onHudFocus(event.currentTarget)}
          onClick={onMenu}
          aria-haspopup="dialog"
          aria-label="Menu"
          title="Lantern"
          disabled={dormant}
        >
          <LanternIcon />
        </button>
      </div>
    </div>
  );
}
