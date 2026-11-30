import { currentStats, SPECIES } from "../content";
import { ROOT_MENU, type ReliquaryGame } from "../engine";
import { objectiveHint, objectivePreview } from "../systems/objective.ts";
import type { Snapshot } from "../types";
import { worldClockLabel } from "../world/world-time.ts";
import { SaveRecoveryStatus } from "./AppStatus";
import { LanternDestinationIcon, LanternIcon } from "./LanternArt.tsx";
import { OverlayPanel } from "./OverlayPanel";
import { PortraitCrest } from "./components/ReliquaryPrimitives.tsx";
import { companionHealthCondition } from "./exploration/companion-health.ts";
import "./lantern-menu.css";

type Destination = Exclude<(typeof ROOT_MENU)[number], "Close">;
const primaryDestinations = ["Party", "Pack", "Reliquary", "Chronicle"] as const;

export function LanternMenu({ game, snap, onImportActivate }: {
  game: ReliquaryGame;
  snap: Snapshot;
  onImportActivate?: () => void;
}) {
  const pactSpecies = Object.values(SPECIES).filter((species) => species.collection !== "legend");
  const bound = pactSpecies.filter((species) => Boolean(snap.caught[species.id])).length;
  const lead = snap.party[0];
  const leadStats = lead ? currentStats(lead) : null;
  const routeHint = objectiveHint(snap.flags, snap.mapName);
  const partyHealth = { fainted: 0, critical: 0 };
  for (const companion of snap.party) {
    const condition = companionHealthCondition(companion.hp, currentStats(companion).hp);
    if (condition) partyHealth[condition]++;
  }
  const partySummary = [
    `${snap.party.length}/4 active`,
    partyHealth.fainted && `${partyHealth.fainted} fainted`,
    partyHealth.critical && `${partyHealth.critical} low HP`,
  ].filter(Boolean).join(" · ");
  const destinationMeta: Record<Destination, string> = {
    Party: partySummary,
    Pack: `${Object.values(snap.inventory).reduce((sum, quantity) => sum + Math.max(0, quantity), 0)} carried`,
    Reliquary: `${bound}/${pactSpecies.length} bound`,
    Chronicle: snap.chronicle.displayTitle,
    Storage: `${snap.box.length} stored`,
    Settings: "Display, travel and offline",
    Save: "Write your journey",
    Export: "Download save",
    Import: "Load a save file",
    Sound: snap.soundOff ? "Muted" : "Audible",
  };

  const renderDestination = (destination: Destination) => {
    const index = ROOT_MENU.indexOf(destination);
    const label = destination === "Sound" ? `Sound: ${snap.soundOff ? "off" : "on"}` : destination;
    return (
      <li key={destination}>
        <button
          type="button"
          aria-label={label}
          aria-description={destination === "Sound" ? undefined : destinationMeta[destination]}
          className={index === snap.menuIndex ? "active" : ""}
          onFocus={() => { game.setMenuIndex(index); game.emitPublic(); }}
          onClick={() => {
            // Open the picker inside this gesture for Safari, with the engine ticket as fallback.
            if (destination === "Import") onImportActivate?.();
            game.chooseMenu(index);
          }}
        >
          <span className="lantern-destination-mark"><LanternDestinationIcon destination={destination} /></span>
          <span className="lantern-destination-copy">
            <span className="rq-menu-title">{label}</span>
            <em>{destinationMeta[destination]}</em>
          </span>
        </button>
      </li>
    );
  };

  return (
    <OverlayPanel
      wide
      title="Lantern"
      titleArt={<LanternIcon />}
      className="lantern-menu"
      closeLabel="Close"
      onClose={() => game.chooseMenu(ROOT_MENU.length - 1)}
      onCloseFocus={() => { game.setMenuIndex(ROOT_MENU.length - 1); game.emitPublic(); }}
    >
      <div className="rq-lantern-summary rq-lantern-meta">
        <div className="lantern-place">
          <strong>{snap.mapName}</strong>
          <span>{worldClockLabel(snap.worldMinutes)} <span aria-hidden="true">·</span> <span className="rq-lantern-purse">{snap.gold} crowns</span></span>
        </div>
        {lead && leadStats ? (
          <div className="rq-lantern-lead">
            <PortraitCrest speciesId={lead.speciesId} alt="" size="sm" />
            <div>
              <span className="rq-lantern-lead-name">{lead.nickname} · Lv {lead.level}</span>
              <span className="rq-lantern-lead-hp">HP {lead.hp}/{leadStats.hp} · MP {lead.mp}/{leadStats.mp}</span>
            </div>
          </div>
        ) : null}
      </div>
      <SaveRecoveryStatus game={game} snap={snap} onlyIssues />
      <ul className="menu-list lantern-primary" aria-label="Adventuring">
        {primaryDestinations.map(renderDestination)}
      </ul>
      {snap.objective ? (
        <section className="lantern-objective" aria-label="Current objective">
          <h3>{objectivePreview(snap.flags, game.mapId) ?? "Current objective"}</h3>
          <p className="sheet-sub">{snap.objective}</p>
          {routeHint ? <p className="sheet-sub">{routeHint}</p> : null}
        </section>
      ) : null}
      <h3 className="lantern-support-title">Journey tools</h3>
      <ul className="menu-list lantern-support" aria-label="Journey tools">
        {ROOT_MENU.slice(primaryDestinations.length, -1).map((destination) =>
          destination === "Close" ? null : renderDestination(destination))}
      </ul>
    </OverlayPanel>
  );
}
