import type { MouseEvent, PointerEvent, RefObject } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  currentStats,
  ITEMS,
  PRACTICE_COST,
  PRACTICE_LORE,
  SKILLS,
  SPECIES,
} from "../content";
import type { ReliquaryGame } from "../engine";
import { ROOT_MENU, STARTER_PACT_REWARD } from "../engine";
import type { DialogView, NamePromptView, Snapshot } from "../types";
import { OverlayPanel } from "./OverlayPanel";
import { DialogScene } from "./DialogScene";
import { OfflineMenuStatus, TitleOfflineProgress } from "./AppStatus";
import { useOverlayFocusTrap } from "./useOverlayFocusTrap.ts";
import { shopBuyAffordability } from "./ui-chrome.ts";
import { objectiveHint, objectivePreview } from "../systems/objective.ts";
import { clearTouchHolds, requestAccessibleStep, updateTouchHold, type HoldId } from "./touch-hold.ts";
import { SceneArtProgress } from "./SceneArtProgress.tsx";
import { BATTLE_BACKDROP_URL, TITLE_ART_URL } from "../assets.ts";
import { isElderhallCandidateBuild } from "../build-flags.ts";
import { portraitSource } from "../portraits.ts";
import { JourneySlotsPanel } from "./components/JourneySlotsPanel.tsx";
import type { JourneySlotId } from "../systems/journeys.ts";
import { ChroniclePanel } from "./components/ChroniclePanel.tsx";
import { getMovementMultiplier } from "../systems/chronicle.ts";
import { isNight, worldClockLabel } from "../world/world-time.ts";
import { BestiaryPanel } from "./components/BestiaryPanel.tsx";
import { CompanionDetailOverlay, PartyPanel, StoragePanel } from "./components/CompanionPanels.tsx";
import { FiligreeSurface, PortraitCrest } from "./components/ReliquaryPrimitives.tsx";

export function TitleScreen({ game, snap }: { game: ReliquaryGame; snap: Snapshot }) {
  const [showJourneys, setShowJourneys] = useState(false);
  const [slotId, setSlotId] = useState<JourneySlotId>(game.journeySlot);
  const [openingJourney, setOpeningJourney] = useState(false);
  const [journeyError, setJourneyError] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const [titleSource, setTitleSource] = useState(TITLE_ART_URL);
  const journeyRef = useRef<HTMLDivElement>(null);
  const journeyButtonRef = useRef<HTMLButtonElement>(null);
  const journeyBackRef = useRef<HTMLButtonElement>(null);
  const art = snap.titleArt;
  const ready = Boolean(art?.total && art.ready === art.total);
  const newReady = ready && art?.kind === "new";
  const continueReady = ready && art?.kind === "saved";
  const openJourney = async (slot: JourneySlotId, action: "start" | "continue", carry = false, seed?: number) => {
    if (openingJourney) return;
    setOpeningJourney(true);
    setJourneyError(false);
    if (!await game.openJourney(slot, action, carry, seed)) {
      setOpeningJourney(false);
      setJourneyError(true);
    }
  };
  const closeJourneys = () => {
    if (openingJourney) return;
    setShowJourneys(false);
    requestAnimationFrame(() => journeyButtonRef.current?.focus({ preventScroll: true }));
  };
  useOverlayFocusTrap(journeyRef, showJourneys);
  useLayoutEffect(() => {
    if (showJourneys) journeyBackRef.current?.focus({ preventScroll: true });
  }, [showJourneys]);
  return (
    <div className="title-screen title-opening">
      <img src={titleSource} alt="" className="title-bg" fetchPriority="high" onError={(event) => {
        if (titleSource !== TITLE_ART_URL) return;
        event.currentTarget.style.visibility = "hidden";
        void game.recoverTitleArtwork().then((source) => {
          if (source) setTitleSource(source);
        });
      }} onLoad={(event) => { event.currentTarget.style.visibility = ""; }} />
      <div className="title-veil" aria-hidden="true" />
      <div className="title-copy" inert={showJourneys}>
        <h1 className="title-word">Reliquary</h1>
        <p className="title-tag">Bind the wild. Keep the old roads.</p>
        <SceneArtProgress
          art={art}
          label={art?.kind === "saved" ? `Preparing your saved location · ${art.location}` : "Preparing Rowan’s cottage…"}
          onRetry={() => void game.retryWorldAssets()}
        />
        {!showJourneys ? (
          <div className="title-actions">
            {snap.hasSave ? <button type="button" className="btn-primary" onClick={() => game.continueGame()} disabled={!continueReady}>
              Continue
            </button> : <button type="button" className="btn-primary" onClick={() => game.startNew()} disabled={!newReady || game.hasNewerSave || game.hasArchivedSave}>
              Start
            </button>}
            {game.canOpenJourneys ? <button ref={journeyButtonRef} type="button" className="btn-ghost" onClick={() => {
              setSlotId(game.journeySlot);
              setJourneyError(false);
              setShowJourneys(true);
            }}>Journeys</button> : null}
          </div>
        ) : null}
        {!showJourneys ? <TitleOfflineProgress worldReady={ready} seed={() => game.seedOfflineArtwork()} /> : null}
        {(game.hasNewerSave || game.hasArchivedSave) && !showJourneys ? (
          <div className="title-save-recovery">
            {game.hasNewerSave ? <>
              <p>A journey here was saved by a newer version. Export it here and import the file in that version.</p>
              <button type="button" className="btn-ghost" onClick={() => setExportFailed(!game.exportRecoverySave())}>
                Export newer save
              </button>
            </> : null}
            {game.hasArchivedSave ? <>
              <p>A previous version archived a journey. Export it here, then use Import from the Lantern menu to resume it.</p>
              <button type="button" className="btn-ghost" onClick={() => setExportFailed(!game.exportRecoverySave(true))}>
                Export archived save
              </button>
            </> : null}
            {exportFailed ? <p role="status">Could not export the save. Try again in the browser that holds it.</p> : null}
          </div>
        ) : null}
      </div>
      {showJourneys ? (
        <div ref={journeyRef} className="journey-dialog" role="dialog" aria-modal="true" aria-label="Journeys"
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.stopPropagation(); closeJourneys(); }
          }}>
          <div className="journey-dialog-sheet">
            <button ref={journeyBackRef} type="button" className="btn-ghost journey-back" disabled={openingJourney} onClick={closeJourneys}>Back</button>
            <JourneySlotsPanel slots={game.journeySlots()} selectedSlotId={slotId} onSelect={setSlotId}
              onContinue={(id) => void openJourney(id, "continue")}
              onStartFresh={(id, carry, seed) => void openJourney(id, "start", carry, seed)}
              pending={openingJourney}
              carryPreview={game.legacySource()} />
            {openingJourney ? <p role="status" className="journey-feedback">Preparing your journey…</p> : null}
            {journeyError ? <p role="status" className="journey-feedback">Could not open that journey. Check storage and try again.</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function LoadingScreen({ progress }: { progress: number }) {
  return (
    <div className="title-screen boot">
      <div className="title-copy">
        <p className="title-kicker">Hollowmere</p>
        <h1 className="title-word">Reliquary</h1>
        <div className="load-bar" aria-label="Loading">
          <div className="load-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
        <p className="title-hint">Lighting the lantern…</p>
      </div>
    </div>
  );
}

export function VictoryScreen({ game }: { game: ReliquaryGame }) {
  return (
    <div className="title-screen">
      <img src={game.imageSource("bg_keep") ?? BATTLE_BACKDROP_URL.keep} alt="" className="title-bg" />
      <div className="title-veil" />
      <div className="title-copy">
        <div className="title-plaque">
          <p className="title-kicker">The Thorn Mark is yours</p>
          <h1 className="title-word">Reliquary</h1>
          <p className="title-tag">
            Warden Cael has tested the compact and found it held. The Hollow Crown still waits west
            of the ash — a later road.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => game.dismissVictory()}
          >
            Walk on
          </button>
        </div>
      </div>
    </div>
  );
}

export function Hud({
  snap,
  mapId,
  onMenu,
  onObjectiveMenu,
  onHudFocus,
  menuButtonRef,
  dormant = false,
}: {
  snap: Snapshot;
  mapId: string;
  onMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  onObjectiveMenu: (event: MouseEvent<HTMLButtonElement>) => void;
  onHudFocus?: (button: HTMLButtonElement) => void;
  menuButtonRef?: RefObject<HTMLButtonElement | null>;
  dormant?: boolean;
}) {
  const lead = snap.party[0];
  const st = lead ? currentStats(lead) : null;
  const companionCritical = lead && st ? lead.hp > 0 && lead.hp * 4 <= st.hp : false;
  const companionFainted = lead ? lead.hp <= 0 : false;
  const hpRatio = lead && st && st.hp > 0 ? Math.max(0, Math.min(1, lead.hp / st.hp)) : 0;
  const preview = objectivePreview(snap.flags, mapId);
  return (
    <div
      className={`hud${dormant ? " hud-dormant" : ""}`}
      aria-hidden={dormant}
      inert={dormant}
    >
      <div className="hud-row">
        <div className="hud-chip hud-chip-grow">
          <div className="hud-location">
            <span className="hud-sigil" aria-hidden="true">
              <svg viewBox="0 0 32 38" focusable="false">
                <path d="M2 1h28v27l-14 8L2 28z" fill="currentColor" />
                <path d="M16 27V12m0 9-7-5m7 2 7-6M9 16l-2-4m16 0 2-4M16 12l-3-5m3 5 4-6M10 28h12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="7" cy="11" r="1.6" /><circle cx="13" cy="6" r="1.6" /><circle cx="20" cy="5" r="1.6" /><circle cx="25" cy="7" r="1.6" />
              </svg>
            </span>
            <div className="hud-location-copy">
              <span className="hud-place">{snap.mapName}</span>
              {mapId === "elderhall" && isNight(snap.worldMinutes) ? <span role="img" className="hud-watch" aria-label="Night watch">☾</span> : null}
              <span className="hud-region-sep" aria-hidden="true">·</span>
              <span className="hud-muted hud-region">{mapId === "elderhall" && isNight(snap.worldMinutes) ? "Night watch" : snap.region}</span>
            </div>
          </div>
          {snap.objective ? (
            <div className="hud-objective-slot">
              <button
                type="button"
                className="hud-objective-btn"
                aria-haspopup="dialog"
                aria-label={`Objective: ${preview}. Open full directions in Lantern`}
                onFocus={(event) => onHudFocus?.(event.currentTarget)}
                onClick={onObjectiveMenu}
              >
                <span className="hud-objective-label">Objective</span>
                <span className="hud-objective-preview">{preview}</span>
                <svg className="hud-objective-chevron" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 12 12 4M5 4h7v7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          ) : null}
          <div className="hud-stats">
            <span className="hud-gold"><span className="hud-coin" aria-hidden="true">◉</span> {snap.gold} cr</span>
            {lead && st ? (
              <span
                className={`hud-muted hud-companion${companionCritical ? " hud-companion-critical" : ""}${companionFainted ? " hud-companion-fainted" : ""}`}
                aria-label={`Lead companion ${lead.nickname}, health ${lead.hp} of ${st.hp}${companionFainted ? ", fainted" : companionCritical ? ", critically wounded" : ""}`}
              >
                <span className="hud-companion-name">{lead.nickname}</span>
                <span className="hud-companion-hp">{lead.hp}/{st.hp} HP</span>
                {companionCritical ? <span className="hud-companion-alert" aria-hidden="true">!</span> : null}
                <span className="hud-companion-meter" aria-hidden="true">
                  <span style={{ width: `${Math.round(hpRatio * 100)}%` }} />
                </span>
              </span>
            ) : (
              <span className="hud-muted hud-companion">No pact yet</span>
            )}
          </div>
        </div>
        <button type="button" className="hud-menu" ref={menuButtonRef} onFocus={(event) => onHudFocus?.(event.currentTarget)} onClick={onMenu} aria-label="Menu">
          <span className="hud-menu-icon" aria-hidden="true">☰</span><span className="hud-menu-label">Menu</span>
        </button>
      </div>
    </div>
  );
}

export function DialogBox({ dialog, game }: { dialog: DialogView; game: ReliquaryGame }) {
  return <DialogScene
    dialog={dialog}
    imageSource={(key) => game.imageSource(key)}
    onAdvance={() => game.activateDialogueAction(dialog.revision, "confirm")}
    onBack={() => game.activateDialogueAction(dialog.revision, "cancel")}
  />;
}

export function NamePrompt({ game, prompt }: { game: ReliquaryGame; prompt: NamePromptView }) {
  const [name, setName] = useState(prompt.draft);
  const customName = name.trim() !== "" && name.trim() !== prompt.speciesName;
  const formRef = useRef<HTMLFormElement>(null);
  useOverlayFocusTrap(formRef, true);
  useLayoutEffect(() => {
    const form = formRef.current;
    const target = window.matchMedia("(pointer: coarse)").matches ? form : form?.querySelector("input");
    target?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    const form = formRef.current;
    const stage = form?.parentElement;
    const viewport = window.visualViewport;
    if (!form || !stage || !viewport) return;

    // The keyboard can shrink or pan the visible viewport while the stage
    // and camera still occupy the layout viewport.
    const fitPrompt = () => {
      const frame = stage.getBoundingClientRect();
      const top = Math.max(0, viewport.offsetTop - frame.top);
      const bottom = Math.max(0, frame.bottom - (viewport.offsetTop + viewport.height));
      form.style.setProperty("--name-viewport-bottom", `${bottom}px`);
      form.style.setProperty("--name-viewport-insets", `${top + bottom}px`);
    };
    fitPrompt();
    viewport.addEventListener("resize", fitPrompt);
    viewport.addEventListener("scroll", fitPrompt);
    window.addEventListener("resize", fitPrompt);
    return () => {
      viewport.removeEventListener("resize", fitPrompt);
      viewport.removeEventListener("scroll", fitPrompt);
      window.removeEventListener("resize", fitPrompt);
    };
  }, []);

  return (
    <form
      ref={formRef}
      className="name-prompt"
      role="dialog"
      aria-modal="true"
      aria-label="Name your creature"
      aria-describedby="creature-name-instructions"
      tabIndex={-1}
      onSubmit={(event) => {
        event.preventDefault();
        if (!customName) return;
        game.submitCreatureName(name);
      }}
    >
      <div className="name-prompt-companion">
        <img src={game.imageSource(`sprite_${prompt.speciesId}`) ?? `/game/sprites/${prompt.speciesId}.png`} alt="" draggable={false} />
        <div>
          <p id="creature-name-instructions">What will you call <strong>{prompt.speciesName}</strong>?</p>
          {prompt.kind === "starter" ? (
            <p className="name-prompt-reward">First pact kept · +{STARTER_PACT_REWARD.sigils} common sigils · +{STARTER_PACT_REWARD.crowns} crowns</p>
          ) : null}
        </div>
      </div>
      <label>
        Creature name
        <input
          aria-label="Creature name"
          value={name}
          maxLength={40}
          onChange={(event) => {
            const draft = event.target.value;
            setName(draft);
            game.updateCreatureNameDraft(draft);
          }}
        />
      </label>
      <div className="dialog-actions name-prompt-actions">
        <button type="submit" className={customName ? "dialog-next" : "dialog-back"} disabled={!customName}>
          Confirm name
        </button>
        <button type="button" className={customName ? "dialog-back" : "dialog-next"} onClick={() => game.submitCreatureName(null)}>
          Keep {prompt.speciesName}
        </button>
      </div>
    </form>
  );
}

function RenameCompanion({ game, uid, nickname }: { game: ReliquaryGame; uid: string; nickname: string }) {
  const [name, setName] = useState(nickname);
  return (
    <form className="rename-form" onSubmit={(event) => {
      event.preventDefault();
      if (!name.trim()) return;
      game.renamePartyCreature(uid, name);
      game.takeRenameSelection(uid);
    }}>
      <label>Creature name <input value={name} maxLength={40} autoFocus onChange={(event) => setName(event.target.value)} /></label>
      <button type="submit" className="btn-primary" disabled={!name.trim()}>Save name</button>
      <button type="button" className="btn-ghost" onClick={() => game.takeRenameSelection(uid)}>Cancel</button>
    </form>
  );
}

export function MenuPanel({ game, snap, onImportActivate }: { game: ReliquaryGame; snap: Snapshot; onImportActivate?: () => void }) {
  const [bestiaryLink, setBestiaryLink] = useState<{
    speciesId: string;
    returnMenu: "party" | "storage";
    uid: string;
    label: string;
  } | null>(null);

  if (!snap.menu) return null;

  if (snap.menu === "chronicle") {
    return <OverlayPanel key="chronicle" title="Living Chronicle" wide onClose={() => game.cancel()} closeLabel="Back">
      <ChroniclePanel state={snap.chronicle} onStateChange={(next) => game.chooseChronicleTitle(next.displayTitle)} />
    </OverlayPanel>;
  }

  if (snap.menu === "lodge") {
    const discoveries = Object.keys(snap.chronicle.counters).filter((key) => key.startsWith("discovery:")).length;
    return <OverlayPanel key="lodge" title="Pactwarden Lodge" onClose={() => game.cancel()} closeLabel="Back">
      <p className="sheet-sub">{snap.chronicle.displayTitle} · {discoveries} discoveries recorded</p>
      <ul className="menu-list">
        <li><button type="button" onClick={() => game.restAtLodge()}>Rest until dawn</button></li>
        <li><button type="button" onClick={() => game.openMenuSection("storage", null)}>Manage companion storage</button></li>
        <li><button type="button" onClick={() => game.openMenuSection("chronicle", null)}>Read the Living Chronicle</button></li>
      </ul>
    </OverlayPanel>;
  }

  if (snap.menu === "settings") {
    const share = Boolean(snap.flags.party_exp_share);
    const haste = Boolean(snap.flags.traversal_haste);
    const movement = getMovementMultiplier(snap.chronicle);
    return <OverlayPanel title="Journey settings" onClose={() => game.cancel()} closeLabel="Back">
      {snap.journeySeed !== null ? <p className="sheet-sub">Encounter seed {snap.journeySeed.toLocaleString()}</p> : null}
      <ul className="menu-list">
        <li><button type="button" aria-pressed={haste} onClick={() => game.setJourneyPreference("traversal_haste", !haste)}>
          <strong>Travel pace</strong><small>{haste ? "Earned pace" : "Standard pace"} · ×{movement.toFixed(2)} earned</small>
        </button></li>
        <li><button type="button" aria-pressed={share} disabled={!game.canSharePartyExperience()}
          onClick={() => game.setJourneyPreference("party_exp_share", !share)}>
          <strong>Party EXP sharing</strong><small>{game.canSharePartyExperience()
            ? (share ? "On · Living reserves earn one third of the base award" : "Off · Participants earn EXP")
            : "Defeat a story boss to unlock"}</small>
        </button></li>
      </ul>
    </OverlayPanel>;
  }

  if ((snap.menu === "party" || snap.menu === "storage") && snap.cardMenu) {
    const returnMenu = snap.menu;
    const cardBeast = [...snap.party, ...snap.box].find((b) => b.uid === snap.cardMenu!.uid);
    const cardSp = cardBeast ? SPECIES[cardBeast.speciesId] : null;
    if (!cardBeast || !cardSp) return null;
    return (
      <OverlayPanel
        wide
        title={cardBeast.nickname}
        subtitle={`#${String(cardSp.collectionNumber).padStart(3, "0")} ${cardSp.name} · Lv ${cardBeast.level} · ${cardSp.combatRole}`}
        onClose={() => game.cancel()}
      >
        {snap.selectedUid === cardBeast.uid ? <RenameCompanion key={cardBeast.uid} game={game} uid={cardBeast.uid} nickname={cardBeast.nickname} /> : <CompanionDetailOverlay
          game={game}
          snap={snap}
          onViewInReliquary={(speciesId, uid) => {
            setBestiaryLink({
              speciesId,
              returnMenu,
              uid,
              label: `Back to ${cardBeast.nickname}`,
            });
            game.openMenuSection("reliquary", null);
          }}
        />}
      </OverlayPanel>
    );
  }

  if (snap.menu === "root") {
    const totalSpecies = Object.values(SPECIES).filter((sp) => sp.collection !== "legend").length;
    const boundCount = Object.values(SPECIES).filter((sp) => sp.collection !== "legend" && Boolean(snap.caught[sp.id])).length;
    const itemCount = Object.values(snap.inventory).reduce((sum, q) => sum + (q > 0 ? q : 0), 0);
    const lead = snap.party[0];
    const leadStats = lead ? currentStats(lead) : null;
    const destinationMeta: Record<string, string> = {
      Party: `${snap.party.length}/4 active`,
      Storage: `${snap.box.length} stored`,
      Reliquary: `${boundCount}/${totalSpecies} bound`,
      Pack: `${itemCount} carried`,
      Chronicle: snap.chronicle.displayTitle,
      Settings: "Battle, travel and training",
      Save: "Write record",
      Export: "JSON backup",
      Import: "Load JSON",
      Sound: snap.soundOff ? "Muted" : "Audible",
    };
    return (
      <OverlayPanel
        wide
        title="Lantern"
        subtitle={snap.objective
          ? `Objective — ${snap.objective}${objectiveHint(snap.flags, snap.mapName) ? `\n\n${objectiveHint(snap.flags, snap.mapName)}` : ""}`
          : undefined}
        closeLabel="Close"
        onClose={() => {
          setBestiaryLink(null);
          game.chooseMenu(ROOT_MENU.length - 1);
        }}
        onCloseFocus={() => { game.setMenuIndex(ROOT_MENU.length - 1); game.emitPublic(); }}
      >
        <FiligreeSurface className="rq-lantern-summary">
          <div className="rq-lantern-meta">
            <div>
              <span className="rq-lantern-place">{snap.mapName} · {worldClockLabel(snap.worldMinutes)}</span>
              <strong className="rq-lantern-purse">{snap.gold} crowns</strong>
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
        </FiligreeSurface>
        <ul className="menu-list rq-lantern-grid">
          {ROOT_MENU.slice(0, -1).map((it, i) => {
            const label = it === "Sound" ? (snap.soundOff ? "Sound: off" : "Sound: on") : it;
            return (
              <li key={it}>
                <button
                  type="button"
                  aria-label={label}
                  className={i === snap.menuIndex ? "active" : ""}
                  onFocus={() => { game.setMenuIndex(i); game.emitPublic(); }}
                  onClick={() => {
                    setBestiaryLink(null);
                    // Open the picker inside this gesture (Safari-safe); the
                    // engine ticket effect stays as the fallback path.
                    if (it === "Import") onImportActivate?.();
                    game.chooseMenu(i);
                  }}
                >
                  <span className="rq-menu-title">{label}</span>
                  <em>{destinationMeta[it] ?? ""}</em>
                </button>
              </li>
            );
          })}
        </ul>
        <OfflineMenuStatus />
      </OverlayPanel>
    );
  }
  if (snap.learnMenu) {
    const beast = snap.party.find((b) => b.uid === snap.learnMenu!.uid);
    const skill = SKILLS[snap.learnMenu.skill];
    return (
      <OverlayPanel
        title={skill?.name ?? snap.learnMenu.skill}
        subtitle={`${beast?.nickname ?? "Your companion"} could learn ${
          skill ? `${skill.name} — ${skill.desc}` : snap.learnMenu.skill
        }. Replacing a skill keeps it in the known skill library for later.`}
        onClose={() => game.cancel()}
      >
        <ul className="menu-list">
          {beast?.skills.map((existingId, i) => (
            <li key={existingId}>
              <button
                type="button"
                className={i === snap.menuIndex ? "active" : ""}
                onClick={() => game.chooseMenu(i)}
              >
                Replace {SKILLS[existingId]?.name ?? existingId}
              </button>
            </li>
          ))}
          <li key="decline">
            <button
              type="button"
              className={(beast?.skills.length ?? 0) === snap.menuIndex ? "active" : ""}
              onClick={() => game.chooseMenu(beast?.skills.length ?? 0)}
            >
              Decline — keep what it knows
            </button>
          </li>
        </ul>
      </OverlayPanel>
    );
  }
  if (snap.menu === "learn") {
    return (
      <OverlayPanel title="No offer to consider" onClose={() => game.cancel()}>
        <p className="sheet-sub">Return to your party when a skill beckons.</p>
      </OverlayPanel>
    );
  }
  if (snap.menu === "party") {
    return (
      <OverlayPanel
        wide
        title="Party"
        subtitle={`Lead walks first in battle. Training costs ${PRACTICE_COST} cr and grants ${PRACTICE_LORE} EXP.`}
        onClose={() => game.cancel()}
      >
        <PartyPanel game={game} snap={snap} />
      </OverlayPanel>
    );
  }
  if (snap.menu === "storage") {
    return (
      <OverlayPanel
        wide
        title="Creature storage"
        subtitle={`Party ${snap.party.length}/4 · Stored ${snap.box.length}`}
        onClose={() => game.cancel()}
      >
        <StoragePanel game={game} snap={snap} />
      </OverlayPanel>
    );
  }
  if (snap.menu === "reliquary") {
    const allSpecies = Object.values(SPECIES);
    const collectionSpecies = allSpecies.filter((sp) => sp.collection !== "legend");
    const boundCount = collectionSpecies.filter((sp) => Boolean(snap.caught[sp.id])).length;
    const seenCount = collectionSpecies.filter((sp) => Boolean(snap.seen[sp.id]) || Boolean(snap.caught[sp.id])).length;
    const progressPct = collectionSpecies.length ? Math.round((boundCount / collectionSpecies.length) * 100) : 0;
    return (
      <OverlayPanel
        wide
        title="Reliquary"
        subtitle={`Bound ${boundCount}/${collectionSpecies.length} · Seen ${seenCount}/${collectionSpecies.length} (${progressPct}% complete)`}
        onClose={() => {
          setBestiaryLink(null);
          game.cancel();
        }}
      >
        <BestiaryPanel
          snap={snap}
          initialSpeciesId={bestiaryLink?.speciesId ?? null}
          returnLabel={bestiaryLink?.label ?? null}
          onReturn={
            bestiaryLink
              ? () => {
                  const target = bestiaryLink;
                  setBestiaryLink(null);
                  game.openMenuSection(target.returnMenu, target.uid);
                }
              : undefined
          }
        />
      </OverlayPanel>
    );
  }
  if (snap.packTarget) {
    return (
      <OverlayPanel
        title={`Use ${ITEMS[snap.packTarget.item]?.name ?? snap.packTarget.item}`}
        subtitle="Choose a companion. Nothing is spent until you pick one."
        onClose={() => game.cancel()}
        closeLabel="Back to the pack"
      >
        <ul className="menu-list target-list">
          {snap.packTarget.targets.map((target, i) => (
            <li key={target.uid}>
              <button
                type="button"
                className={i === snap.menuIndex ? "active" : ""}
                onClick={() => game.chooseMenu(i)}
              >
                {target.nickname} <em>{target.hp}</em>
                <span className="muted"> — {target.note}</span>
              </button>
            </li>
          ))}
          {snap.packTarget.targets.length === 0 ? (
            <li className="empty">Nobody here would benefit.</li>
          ) : null}
        </ul>
      </OverlayPanel>
    );
  }
  if (snap.menu === "items") {
    const ids = game.usableItems();
    const stones = Object.keys(snap.inventory).filter(
      (id) => (snap.inventory[id] ?? 0) > 0 && ITEMS[id]?.kind === "sigil",
    );
    return (
      <OverlayPanel title="Pack" onClose={() => game.cancel()}>
        <ul className="menu-list">
          {ids.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                className={i === snap.menuIndex ? "active" : ""}
                onClick={() => game.chooseMenu(i)}
              >
                {ITEMS[id]?.name ?? id}
                <em>×{snap.inventory[id]}</em>
              </button>
            </li>
          ))}
          {ids.length === 0 ? <li className="empty">No usable items.</li> : null}
        </ul>
        {stones.length > 0 ? (
          <p className="sheet-sub">
            Binding stones:{" "}
            {stones.map((id) => `${ITEMS[id]?.name} ×${snap.inventory[id]}`).join(" · ")}
          </p>
        ) : null}
      </OverlayPanel>
    );
  }
  return null;
}

export function Meter({
  label,
  value,
  max,
  kind,
  longLabel,
}: {
  label: string;
  value: number;
  max: number;
  kind: "hp" | "mp";
  /** Accessible/visible full label; defaults from the visual kind (S31: never
   * infer a resource's meaning from styling alone). */
  longLabel?: string;
}) {
  const pct = max <= 0 ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  const resolvedLabel = longLabel ?? (kind === "hp" ? "Health" : "Mana");
  return (
    <div className="meter" role="group" aria-label={`${resolvedLabel} ${value} of ${max}`}>
      <div className="meter-head">
        <span className="meter-kicker">{resolvedLabel}</span>
        <span className="meter-frac">
          <abbr title={resolvedLabel} className="meter-abbr">
            {label}
          </abbr>{" "}
          {value}/{max}
        </span>
      </div>
      <div className="meter-track" aria-hidden>
        <div className={`meter-fill ${kind}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ShopPanel({ game, snap }: { game: ReliquaryGame; snap: Snapshot }) {
  const [portraitFailed, setPortraitFailed] = useState(false);
  const elderhallVendor = game.mapId === "shop_in";
  const namedVendor = elderhallVendor || game.mapId === "keep_shop";
  const vendor = elderhallVendor ? "Calder" : "Chandler";
  const list =
    snap.shopMode === "buy"
      ? snap.shopStock
      : Object.keys(snap.inventory).filter((id) => (snap.inventory[id] ?? 0) > 0 && ITEMS[id]);
  const selectedId = list[snap.shopIndex];
  const selected = selectedId ? ITEMS[selectedId] : null;
  const quote = selectedId ? game.shopQuote(selectedId, snap.shopMode) : null;
  const canAffordBuy = quote?.side === "buy" ? snap.gold >= quote.price : true;
  const trades = snap.chronicle.merchants[snap.merchantId] ?? 0;

  return (
    <OverlayPanel
      title={namedVendor ? snap.mapName : "Chandler"}
      subtitle={`${namedVendor ? `${vendor} · ` : ""}${snap.gold} crowns in purse`}
      onClose={() => game.cancel()}
      closeLabel="Leave"
    >
      <div className="shop-tabs">
        {isElderhallCandidateBuild() && !portraitFailed ? (
          <img className="shop-portrait" src={game.imageSource(elderhallVendor ? "portrait_shopkeep" : "portrait_chandler") ??
            portraitSource(elderhallVendor ? "shopkeep" : "chandler", true)} alt=""
            width={40} height={52} onError={() => setPortraitFailed(true)} />
        ) : null}
        <button
          type="button"
          className={snap.shopMode === "buy" ? "active" : ""}
          onClick={() => game.setShopTab("buy")}
        >
          Buy
        </button>
        <button
          type="button"
          className={snap.shopMode === "sell" ? "active" : ""}
          onClick={() => game.setShopTab("sell")}
        >
          Sell
        </button>
      </div>
      {trades >= 10 ? <p className="sheet-sub">Trade history · {trades.toLocaleString()} completed trades</p> : null}
      <ul className="menu-list shop-list">
        {list.map((id, i) => {
          const it = ITEMS[id]!;
          const { base, price } = game.shopQuote(id, snap.shopMode)!;
          const owned = snap.inventory[id] ?? 0;
          const unaffordable = snap.shopMode === "buy" && shopBuyAffordability(snap.gold, price) === "unaffordable";
          const affordable = snap.shopMode === "buy" && !unaffordable;
          return (
            <li key={id}>
              <button
                type="button"
                className={`shop-row${i === snap.shopIndex ? " active" : ""}${unaffordable ? " unaffordable" : ""}${affordable ? " affordable" : ""}`}
                aria-pressed={i === snap.shopIndex}
                onClick={() => game.previewShopRow(i)}
              >
                <span className="shop-row-main">
                  <span className="shop-row-name">{it.name}</span>
                  <span className="shop-row-desc">{it.desc}</span>
                </span>
                <span className="shop-row-price">
                  <em>
                    {price} cr
                    {snap.shopMode === "buy" ? ` · own ×${owned}` : ` · sell ×${owned}`}
                  </em>
                  {unaffordable ? <span className="shop-row-note">Need {price} cr</span> : null}
                  {base !== price ? <span className="shop-row-note">{base - price > 0 ? `Save ${base - price} cr` : `+${price - base} cr loyalty`}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {quote && snap.shopMode === "buy" ? (
        <button
          type="button"
          className="btn-primary shop-buy-btn"
          disabled={!canAffordBuy}
          onClick={() => game.shopConfirm()}
        >
          {canAffordBuy
            ? `Buy for ${quote.price} cr`
            : `Need ${quote.price} cr (${snap.gold} in purse)`}
        </button>
      ) : null}
      {quote && snap.shopMode === "sell" ? (
        <button
          type="button"
          className="btn-primary shop-buy-btn"
          onClick={() => game.shopConfirm()}
        >
          {`Sell for ${quote.price} cr`}
        </button>
      ) : null}
      {selected ? (
        <p className="sheet-sub shop-detail" aria-live="polite">
          {selected.desc}
          {snap.shopMode === "buy" && !canAffordBuy
            ? ` — ${quote?.price} cr required (short ${(quote?.price ?? 0) - snap.gold}).`
            : null}
        </p>
      ) : null}
    </OverlayPanel>
  );
}

export function TouchPad({ game, variant = "full", dialog }: {
  game: ReliquaryGame;
  variant?: "full" | "dialog";
  dialog: DialogView | null;
}) {
  const dialogActive = Boolean(dialog);
  const heldRef = useRef<Map<string, Set<HoldId>>>(new Map());
  const accessibleStops = useRef(new Set<() => void>());
  const accessibleSequence = useRef(0);
  const hold = (code: string, pointerId: HoldId, on: boolean) => {
    const transition = updateTouchHold(heldRef.current, code, pointerId, on);
    if (transition !== null) game.holdKey(code, transition);
  };
  // S25: a held key must not outlive the control that owns it. The pad STAYS
  // MOUNTED across the world↔dialog transition (only its variant changes), so
  // release on dialogue/variant change and final unmount — classic mode keeps
  // its full pad mounted during dialogue, but a prior movement hold must end.
  useEffect(() => {
    const held = heldRef.current;
    const stops = accessibleStops.current;
    const release = () => {
      for (const stop of stops) stop();
      stops.clear();
      for (const code of clearTouchHolds(held)) game.holdKey(code, false);
    };
    const orientation = window.matchMedia("(orientation: portrait)");
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") release();
    };
    orientation.addEventListener("change", release);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      orientation.removeEventListener("change", release);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      release();
    };
  }, [game, variant, dialogActive]);
  const dir = (code: string) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
      hold(code, e.pointerId, true);
    },
    onPointerUp: (e: PointerEvent<HTMLButtonElement>) => hold(code, e.pointerId, false),
    onPointerCancel: (e: PointerEvent<HTMLButtonElement>) => hold(code, e.pointerId, false),
    onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) => hold(code, e.pointerId, false),
    onClick: (e: MouseEvent<HTMLButtonElement>) => {
      // Pointer presses already drive a hold. Keyboard and screen-reader
      // activation generate a detail=0 click; request one discrete step.
      if (e.detail !== 0) return;
      const id = `accessible-${++accessibleSequence.current}`;
      const stopRef: { current?: () => void } = {};
      let done = false;
      const stop = requestAccessibleStep(
        () => ({
          canMove: game.mode === "world" && !game.dialog && !game.menu,
          moving: game.moving,
          map: game.mapId,
          x: game.tx,
          y: game.ty,
        }),
        (on) => hold(code, id, on),
        {
          frame: (fn) => requestAnimationFrame(fn),
          cancelFrame: (handle) => cancelAnimationFrame(handle),
          timeout: (fn, ms) => window.setTimeout(fn, ms),
          cancelTimeout: (handle) => window.clearTimeout(handle),
        },
        () => { done = true; if (stopRef.current) accessibleStops.current.delete(stopRef.current); },
      );
      stopRef.current = stop;
      if (!done) accessibleStops.current.add(stop);
    },
  });
  return (
    <div className={`touch touch-${variant}`} role="group" aria-label={dialogActive ? "Dialog controls" : "Movement controls"}>
      {variant === "full" ? (
        <div className="dpad">
          <button type="button" className="d up" aria-label="North" {...dir("KeyW")}>
            <span aria-hidden="true" />
          </button>
          <button type="button" className="d left" aria-label="West" {...dir("KeyA")}>
            <span aria-hidden="true" />
          </button>
          <button type="button" className="d right" aria-label="East" {...dir("KeyD")}>
            <span aria-hidden="true" />
          </button>
          <button type="button" className="d down" aria-label="South" {...dir("KeyS")}>
            <span aria-hidden="true" />
          </button>
        </div>
      ) : (
        <p className="touch-dialog-hint">
          A · {dialog?.primaryLabel}{dialog?.secondaryLabel ? ` · B · ${dialog.secondaryLabel}` : ""}
        </p>
      )}
      <div className="ab">
        {(!dialogActive || dialog?.secondaryLabel) ? (
          <button type="button" className="b-btn" aria-label={`B — ${dialog ? dialog.secondaryLabel : "Cancel"}`}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => game.activateDialogueAction(dialog?.revision ?? null, "cancel")}>
            B
          </button>
        ) : <span className="b-btn-placeholder" aria-hidden="true" />}
        <button type="button" className="a-btn" aria-label={`A — ${dialog?.primaryLabel ?? "Interact"}`}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => game.activateDialogueAction(dialog?.revision ?? null, "confirm")}>
          A
        </button>
      </div>
    </div>
  );
}

export function Toast({ text, className }: { text: string; className?: string }) {
  return <div role="status" className={className ? `toast ${className}` : "toast"}>{text}</div>;
}
