import { PactCamp } from "./PactCamp.tsx";
import { StoneHall } from "./StoneHall.tsx";
import { ItemPicture, SpeakerPicture } from "./components/Illustration.tsx";
import { useKeyboardInteractionHint } from "./interaction-input";
import type { WorldInteraction } from "../types";
import type { KeyboardEvent as ReactKeyboardEvent, MouseEvent, PointerEvent, RefObject } from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  companionStatBreakdown,
  ITEMS,
  PRACTICE_COST,
  SKILLS,
  SPECIES,
} from "../content";
import type { ReliquaryGame } from "../engine";
import { STARTER_PACT_REWARD } from "../engine";
import type { DialogView, NamePromptView, Snapshot } from "../types";
import type { Stats } from "../types";
import { BOND_MILESTONES, TRAINING_ATTRIBUTES, TRAINING_MARKS_PER_POINT } from "../systems/companion-development.ts";
import { OverlayPanel } from "./OverlayPanel";
import { DialogScene, FirstPactConfirmation } from "./DialogScene";
import { MenuActivityStatus, TitleOfflineProgress } from "./AppStatus";
import { useOverlayFocusTrap } from "./useOverlayFocusTrap.ts";
import { shopBuyAffordability } from "./ui-chrome.ts";
import { clearTouchHolds, requestAccessibleStep, updateTouchHold, type HoldId } from "./touch-hold.ts";
import { SceneArtProgress } from "./SceneArtProgress.tsx";
import { BATTLE_BACKDROP_URL, TITLE_ART_URL } from "../assets.ts";
import { isElderhallCandidateBuild } from "../build-flags.ts";
import { portraitSource } from "../portraits.ts";
import { JourneySlotsPanel } from "./components/JourneySlotsPanel.tsx";
import type { JourneySlotId } from "../systems/journeys.ts";
import { ChroniclePanel } from "./components/ChroniclePanel.tsx";
import { BRIAR_SURVEY, briarSurvey } from "../world/briar-habitats.ts";
import { BestiaryPanel } from "./components/BestiaryPanel.tsx";
import { CompanionDetailOverlay, CompanionManagementPanel, type StorageView } from "./components/CompanionPanels.tsx";
import { useTitleNavigation } from "./useTitleNavigation.ts";
import { TitleScore } from "./TitleScore.tsx";
import { OldRoadScene } from "./OldRoadScene.tsx";
import { JourneySettings } from "./JourneySettings.tsx";
import { LanternMenu } from "./LanternMenu.tsx";

export function TitleScreen({ game, snap }: { game: ReliquaryGame; snap: Snapshot }) {
  const [showJourneys, setShowJourneys] = useState(false);
  const title = useTitleNavigation(showJourneys);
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
    <div ref={title} className="title-screen title-opening">
      <img src={titleSource} alt="" className="title-bg" fetchPriority="high" onError={(event) => {
        if (titleSource !== TITLE_ART_URL) return;
        event.currentTarget.style.visibility = "hidden";
        void game.recoverTitleArtwork().then((source) => {
          if (source) setTitleSource(source);
        });
      }} onLoad={(event) => { event.currentTarget.style.visibility = ""; }} />
      <OldRoadScene road={game.titleRoad} />
      <div className="title-veil" aria-hidden="true" />
      <div className="title-copy" inert={showJourneys}>
        <h1 className="title-word">Reliquary</h1>
        <svg className="road-seal" aria-hidden="true" width="184" height="22" viewBox="0 0 184 22" fill="currentColor">
          <path d="M0 11L70 10L79 11L70 12ZM184 11L114 10L105 11L114 12Z M92 1L95 8L103 11L95 14L92 21L89 14L81 11L89 8Z" />
          <path d="M92 7L94 11L92 15L90 11Z" fill="#634223" />
        </svg>
        <p className="title-tag">Bind the wild. Keep the old roads.</p>
        <SceneArtProgress
          art={art}
          label={art?.kind === "saved" ? `Preparing your saved location · ${art.location}` : "Preparing Rowan’s cottage…"}
          onRetry={() => void game.retryWorldAssets()}
          entry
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
              setExportFailed(false);
              setShowJourneys(true);
            }}>Journeys</button> : null}
          </div>
        ) : null}
        {!showJourneys ? <TitleOfflineProgress worldReady={ready} seed={() => game.seedOfflineArtwork()} /> : null}
        {(game.hasNewerSave || game.hasArchivedSave) && !showJourneys ? (
          <div className="title-save-recovery">
            {game.hasNewerSave ? <>
              <p>A journey here needs another version of Reliquary. Export it here and import the file in a version that supports it.</p>
              <button type="button" className="btn-ghost" onClick={() => setExportFailed(!game.exportRecoverySave())}>
                Export newer save
              </button>
            </> : null}
            {game.hasArchivedSave ? <>
              <p>A previous version archived a journey. Export it here, then open Lantern → Settings → Save &amp; Backup to import it.</p>
              <button type="button" className="btn-ghost" onClick={() => setExportFailed(!game.exportRecoverySave(true))}>
                Export archived save
              </button>
            </> : null}
            {exportFailed ? <p role="status">Could not export the save. Try again in the browser that holds it.</p> : null}
          </div>
        ) : null}
      </div>
      <TitleScore key={game.titleRoad.period} period={game.titleRoad.period} inert={showJourneys} />
      {showJourneys ? (
        <div ref={journeyRef} className="journey-dialog" role="dialog" aria-modal="true" aria-label="Journeys"
          onKeyDown={(event) => {
            if (event.key === "Escape") { event.stopPropagation(); closeJourneys(); }
          }}>
          <div className="journey-dialog-sheet">
            <button ref={journeyBackRef} type="button" className="btn-ghost journey-back" disabled={openingJourney} onClick={closeJourneys}>Back</button>
            <JourneySlotsPanel slots={game.journeySlots()} selectedSlotId={slotId} onSelect={(id) => { setSlotId(id); setExportFailed(false); }}
              onExport={(id, archived) => setExportFailed(!game.exportRecoverySave(archived, id))}
              onContinue={(id) => void openJourney(id, "continue")}
              onStartFresh={(id, carry, seed) => void openJourney(id, "start", carry, seed)}
              pending={openingJourney}
              carryPreview={game.legacySource()} />
            {openingJourney ? <p role="status" className="journey-feedback">Preparing your journey…</p> : null}
            {journeyError ? <p role="status" className="journey-feedback">Could not open that journey. Check storage and try again.</p> : null}
            {exportFailed ? <p role="status" className="journey-feedback">Could not export this journey. Try again in the browser that holds it.</p> : null}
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
            Warden Cael has tested the compact and found it held. Follow the west grate in southern Ashenbarrow to Sela on Westroad. The Hollow Crown waits beyond.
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

export function DialogBox({ dialog, game }: { dialog: DialogView; game: ReliquaryGame }) {
  if (dialog.kind === "first-pact-confirmation") {
    return <FirstPactConfirmation
      dialog={dialog}
      onAccept={() => game.activateDialogueAction(dialog.revision, "acceptFirstPact")}
      onDecline={() => game.activateDialogueAction(dialog.revision, "cancel")}
    />;
  }
  return <DialogScene
    dialog={dialog}
    imageSource={(key) => game.imageSource(key)}
    onAdvance={() => game.activateDialogueAction(dialog.revision, "confirm")}
    onBack={() => game.activateDialogueAction(dialog.revision, "cancel")}
    onReviewStarter={() => game.activateDialogueAction(dialog.revision, "reviewStarter")}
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
            <p className="name-prompt-reward">First pact kept · <span>+{STARTER_PACT_REWARD.sigils} common sigils ·</span> <span>+{STARTER_PACT_REWARD.crowns} crowns</span></p>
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

// Give Z the same target as Enter and Space. Selecting a row, switching
// shop modes or leaving the shop must never confirm a trade.
function confirmFocusedButton(event: ReactKeyboardEvent<HTMLDivElement>) {
  if (!(event.target instanceof HTMLButtonElement)) {
    if (["Enter", "Space", "KeyZ"].includes(event.code)) event.stopPropagation();
    return;
  }
  if (event.code !== "KeyZ") return;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) event.target.click();
}

export function MenuPanel({ game, snap, onImportActivate, codexBackRef }: {
  game: ReliquaryGame;
  snap: Snapshot;
  onImportActivate?: () => void;
  codexBackRef: RefObject<(() => void) | null>;
}) {
  const [selectedSpeciesId, setSelectedSpeciesId] = useState<string | null>(null);
  const [storageView, setStorageView] = useState<StorageView>({ elementFilter: "all", sort: "level" });
  const [bestiaryLink, setBestiaryLink] = useState<{
    returnMenu: "party" | "storage";
    uid: string;
    label: string;
  } | null>(null);

  const companionLinkRef = useRef<HTMLButtonElement>(null);
  const returningCompanion = useRef<string | null>(null);
  const backFromCodex = useCallback(() => {
    if (bestiaryLink) {
      returningCompanion.current = bestiaryLink.uid;
      setBestiaryLink(null);
      setSelectedSpeciesId(null);
      game.openMenuSection(bestiaryLink.returnMenu, bestiaryLink.uid);
    } else if (selectedSpeciesId) {
      setSelectedSpeciesId(null);
    } else {
      game.cancel();
    }
  }, [bestiaryLink, game, selectedSpeciesId]);

  useLayoutEffect(() => {
    if (snap.menu !== "reliquary") return;
    codexBackRef.current = backFromCodex;
    const onCancelKey = (event: KeyboardEvent) => {
      const nativeField = event.target instanceof HTMLElement &&
        event.target.closest("input, textarea, select, [contenteditable='true']");
      if (event.key !== "Escape" && (event.code !== "KeyX" || nativeField)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) backFromCodex();
    };
    // Capture cancellation before the world listener, including the interval
    // between mounting the collection and assigning initial dialog focus.
    document.addEventListener("keydown", onCancelKey, true);
    return () => {
      codexBackRef.current = null;
      document.removeEventListener("keydown", onCancelKey, true);
    };
  }, [backFromCodex, codexBackRef, snap.menu]);

  useLayoutEffect(() => {
    if (returningCompanion.current && returningCompanion.current === snap.cardMenu?.uid) {
      returningCompanion.current = null;
      companionLinkRef.current?.focus({ preventScroll: true });
    }
  }, [snap.cardMenu?.uid]);

  if (!snap.menu) return null;

  if (snap.menu === "chronicle") {
    return <OverlayPanel key="chronicle" page="chronicle" title="Living Chronicle" wide onClose={() => game.cancel()} closeLabel="Back">
      <ChroniclePanel state={snap.chronicle} onStateChange={(next) => game.chooseChronicleTitle(next.displayTitle)} />
    </OverlayPanel>;
  }

  if (snap.menu === "lodge") {
    const discoveries = Object.keys(snap.chronicle.counters).filter((key) => key.startsWith("discovery:")).length;
    const lodgeLessons = snap.chronicle.counters.lodgeLesson ?? 0;
    const survey = briarSurvey(snap.flags);
    const filed = snap.chronicle.counters[BRIAR_SURVEY.receipt] ?? 0;
    return <OverlayPanel key="lodge" title="Pactwarden Lodge" onClose={() => game.cancel()} closeLabel="Back">
      <p className="sheet-sub">{snap.chronicle.displayTitle} · {discoveries} discoveries · {lodgeLessons.toLocaleString()} {lodgeLessons === 1 ? "Lodge lesson" : "Lodge lessons"} recorded</p>
      <LodgeCompanionCare game={game} snap={snap} />
      <section className="rq-lodge-roster" aria-label="Companion care and field notes">
        <h3>Companion care and field notes</h3>
        <p>Every pact keeps its own bond, training, and technique record. These grow through play and stay with that companion in the Reliquary.</p>
        {snap.party.length ? <ul className="rq-lodge-roster-list">{snap.party.map((beast) => {
          const mastered = Object.entries(beast.skillUses ?? {}).sort((a, b) => b[1] - a[1]);
          const best = mastered[0];
          const skill = best ? SKILLS[best[0]]?.name ?? best[0] : null;
          const bond = beast.bond ?? 0;
          const nextBond = BOND_MILESTONES.find((rank) => rank > bond);
          const earned = Object.values(beast.training ?? {}).reduce((sum, marks) => sum + Math.floor(marks / TRAINING_MARKS_PER_POINT), 0);
          const knownSkills = beast.knownSkills?.length ?? beast.skills.length;
          return <li key={beast.uid}>
            <strong>{beast.nickname}</strong><small>{SPECIES[beast.speciesId]?.name ?? beast.speciesId} · {beast.ascension ? `${beast.ascension} path` : "Unsworn path"} · {beast.deeds ?? 0} field deeds</small>
            <span>Bond {bond}{nextBond ? ` · ${nextBond - bond} to next bond rank` : " · further bonds strengthen techniques"}</span>
            <span>{earned} earned training {earned === 1 ? "point" : "points"} · {knownSkills} in skill library · {beast.skills.length}/4 equipped</span>
            <span>{skill ? `Most practiced: ${skill} · ${best![1].toLocaleString()} uses` : "Field note: use a technique in battle to begin its personal record."}</span>
          </li>;
        })}</ul> : <p>No companions travel with you yet. Your records will appear here after your first pact.</p>}
      </section>
      {survey.state !== "available" || filed > 0 ? <section aria-label={BRIAR_SURVEY.name}>
        <h3>{BRIAR_SURVEY.name}</h3>
        {filed > 0 ? <p>{filed.toLocaleString()} {filed === 1 ? "survey" : "surveys"} filed</p> : null}
        {survey.state === "ready" ? <p>Return both notes to the Wayfarer.</p> : null}
        {survey.state === "active" ? <ul>{survey.missing.map((site) => <li key={site.id}>{site.hint}</li>)}</ul> : null}
      </section> : null}
      <ul className="menu-list">
        <li><button type="button" onClick={() => game.restAtLodge()}>Rest until dawn</button></li>
        <li><button type="button" onClick={() => game.openMenuSection("storage", null)}>Manage companion storage</button></li>
        <li><button type="button" onClick={() => game.openMenuSection("chronicle", null)}>Read the Living Chronicle</button></li>
      </ul>
    </OverlayPanel>;
  }

  if (snap.menu === "settings") {
    return <JourneySettings game={game} snap={snap} onImportActivate={onImportActivate} />;
  }

  if ((snap.menu === "party" || snap.menu === "storage") && snap.cardMenu) {
    const returnMenu = snap.menu;
    const cardBeast = [...snap.party, ...snap.box].find((b) => b.uid === snap.cardMenu!.uid);
    const cardSp = cardBeast ? SPECIES[cardBeast.speciesId] : null;
    if (!cardBeast || !cardSp) return null;
    return (
      <OverlayPanel
        key={cardBeast.uid}
        wide
        title={cardBeast.nickname}
        subtitle={`#${String(cardSp.collectionNumber).padStart(3, "0")} ${cardSp.name} · Lv ${cardBeast.level} · ${cardSp.combatRole}`}
        onClose={() => game.cancel()}
      >
        <MenuActivityStatus game={game} snap={snap} />
        {snap.selectedUid === cardBeast.uid ? <RenameCompanion key={cardBeast.uid} game={game} uid={cardBeast.uid} nickname={cardBeast.nickname} /> : <CompanionDetailOverlay
          game={game}
          snap={snap}
          reliquaryButtonRef={companionLinkRef}
          onViewInReliquary={(speciesId, uid) => {
            setSelectedSpeciesId(speciesId);
            setBestiaryLink({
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

  if (snap.menu === "stoneHall") return <StoneHall game={game} snap={snap} />;
  if (snap.menu === "pactCamp") return <PactCamp game={game} snap={snap} />;
  if (snap.menu === "root") {
    return <LanternMenu game={game} snap={snap} />;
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
  if (snap.menu === "party" || snap.menu === "storage") {
    return <CompanionManagementPanel game={game} snap={snap} storageView={storageView} onStorageViewChange={setStorageView} />;
  }
  if (snap.menu === "reliquary") {
    return (
      <OverlayPanel
        key="reliquary"
        page="reliquary"
        wide
        className="creature-codex"
        title="Reliquary"
        closeLabel={bestiaryLink?.label ?? (selectedSpeciesId ? "Back to collection" : "Back")}
        onClose={backFromCodex}
        onKeyDown={(event) => {
          if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
            // Keep native scrolling and form navigation inside the collection.
            event.stopPropagation();
          }
        }}
      >
        <BestiaryPanel snap={snap} selectedSpeciesId={selectedSpeciesId} onSelectSpecies={setSelectedSpeciesId} />
      </OverlayPanel>
    );
  }
  if (snap.packTarget) {
    return (
      <OverlayPanel
        key="itemTarget"
        title={`Use ${ITEMS[snap.packTarget.item]?.name ?? snap.packTarget.item}`}
        subtitle="Choose a companion. Nothing is spent until you pick one."
        onClose={() => game.cancel()}
        closeLabel="Back to the pack"
        onKeyDown={confirmFocusedButton}
      >
        <ul className="menu-list target-list">
          {snap.packTarget.targets.map((target, i) => (
            <li key={target.uid}>
              <button
                type="button"
                className={i === snap.menuIndex ? "active" : ""}
                onFocus={() => { game.setMenuIndex(i); game.emitPublic(); }}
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
      <OverlayPanel page="pack" title="Pack" onClose={() => game.cancel()} onKeyDown={confirmFocusedButton}>
        <MenuActivityStatus game={game} snap={snap} />
        <ul className="menu-list">
          {ids.map((id, i) => (
            <li key={id}>
              <button
                type="button"
                className={i === snap.menuIndex ? "active" : ""}
                onFocus={() => { game.setMenuIndex(i); game.emitPublic(); }}
                onClick={() => game.chooseMenu(i)}
              >
                <span><ItemPicture id={id} />{ITEMS[id]?.name ?? id}</span>
                <em>×{snap.inventory[id]}</em>
              </button>
            </li>
          ))}
          {ids.length === 0 ? <li className="empty">No usable items.</li> : null}
        </ul>
        {stones.length > 0 ? (
          <section
            className="pack-stones"
            aria-labelledby="pack-stones-title"
            tabIndex={0}
            onKeyDown={(event) => {
              // This reading stop can be the only content in the Pack.
              // Stop a pending native scroll at either edge, even when
              // Home, Page Down and End are pressed in quick succession.
              if (event.key === "Home" || event.key === "End") {
                const body = event.currentTarget.closest<HTMLElement>(".overlay-panel-body");
                if (body) {
                  event.preventDefault();
                  body.scrollTop = event.key === "Home" ? 0 : body.scrollHeight;
                }
              }
              // Reading the counts must never activate a selected item.
              if (["ArrowUp", "ArrowDown", "KeyW", "KeyS", "Space", "Enter", "KeyZ"].includes(event.code)) {
                event.stopPropagation();
              }
            }}
          >
            <h3 id="pack-stones-title">Binding stones</h3>
            <ul>
              {stones.map(id => <li key={id}>
                <span><ItemPicture id={id} />{ITEMS[id]?.name}</span>
                <span>×{snap.inventory[id]}</span>
              </li>)}
            </ul>
          </section>
        ) : null}
      </OverlayPanel>
    );
  }
  return null;
}

function LodgeCompanionCare({ game, snap }: { game: ReliquaryGame; snap: Snapshot }) {
  const [uid, setUid] = useState(snap.party[0]?.uid ?? "");
  const [attribute, setAttribute] = useState<keyof Stats>("atk");
  const [quantity, setQuantity] = useState("1");
  const selected = snap.party.find((beast) => beast.uid === uid) ?? snap.party[0];
  const lessons = Number(quantity);
  const validQuantity = Number.isSafeInteger(lessons) && lessons > 0;
  const cost = validQuantity ? lessons * PRACTICE_COST : 0;
  const affordable = validQuantity && cost <= snap.gold;
  const stats = selected ? companionStatBreakdown(selected) : null;
  return <section className="rq-lodge-lesson" aria-label="Lodge training">
    <h3>Focused lessons</h3>
    <p>Each {PRACTICE_COST}-crown lesson adds one permanent point.</p>
    {selected && stats ? <div className="rq-lodge-lesson-controls">
      <label>Companion<select value={selected.uid} onChange={(event) => setUid(event.target.value)}>
        {snap.party.map((beast) => <option key={beast.uid} value={beast.uid}>{beast.nickname}</option>)}
      </select></label>
      <label>Attribute<select value={attribute} onChange={(event) => setAttribute(event.target.value as keyof Stats)}>
        {Object.entries(TRAINING_ATTRIBUTES).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select></label>
      <label>Lessons<input type="number" inputMode="numeric" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
      <button className="btn-primary" type="button" disabled={selected.hp <= 0 || !affordable || !game.canWriteSave}
        onClick={() => game.trainLodgeCompanionAttribute(selected.uid, attribute, lessons)}>
        {validQuantity ? `Train for ${cost.toLocaleString()} crowns` : "Train"}
      </button>
      <small>{TRAINING_ATTRIBUTES[attribute]} {stats.final[attribute].toLocaleString()}{affordable ? ` → ${Math.min(Number.MAX_SAFE_INTEGER, stats.final[attribute] + lessons).toLocaleString()}` : ""} · {stats.natural[attribute].toLocaleString()} natural · {stats.training[attribute].toLocaleString()} from training</small>
      {!game.canWriteSave ? <small>This journey is read-only. Reclaim save access before taking a paid lesson.</small> : null}
      {selected.hp === 0 ? <small>Rest this companion before a focused lesson.</small> : null}
      {validQuantity && !affordable ? <small>You have {snap.gold.toLocaleString()} crowns available.</small> : null}
    </div> : <p>Make your first pact to begin Lodge lessons.</p>}
  </section>;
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
  const speaker = elderhallVendor ? "shopkeep" : "chandler";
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
      page="shop"
      title={namedVendor ? snap.mapName : "Chandler"}
      subtitle={`${namedVendor ? `${vendor} · ` : ""}${snap.gold} crowns in purse`}
      onClose={() => game.cancel()}
      closeLabel="Leave"
      onKeyDown={confirmFocusedButton}
      footer={<>
        <MenuActivityStatus game={game} snap={snap} />
        {selected && quote ? (
          <>
            <div id="shop-selection" className="shop-detail" aria-live="polite" aria-atomic="true">
              <ItemPicture id={selected.id} detail />
              <span>
                <strong className="shop-detail-name">{selected.name}</strong>
                <span className="shop-purse">Purse {snap.gold} cr</span>
                <span className="shop-owned"> · Own ×{snap.inventory[selected.id] ?? 0}</span>
              </span>
            </div>
            <button
              type="button"
              className="btn-primary shop-buy-btn"
              aria-describedby="shop-selection"
              disabled={!canAffordBuy}
              onClick={() => game.shopConfirm()}
            >
              {snap.shopMode === "sell" ? `Sell for ${quote.price} cr`
                : canAffordBuy ? `Buy for ${quote.price} cr` : `Need ${quote.price} cr`}
            </button>
          </>
        ) : <p className="sheet-sub">Nothing to sell.</p>}
      </>}
    >
      <div className="shop-tabs" role="group" aria-label="Shop mode">
        {isElderhallCandidateBuild() && !portraitFailed ? (
          <SpeakerPicture shop key={speaker} speaker={speaker}
            fallback={game.imageSource("portrait_" + speaker) ?? portraitSource(speaker, true)}
            onFailure={() => setPortraitFailed(true)} />
        ) : null}
        <span className="shop-mode">Mode</span>
        <button
          type="button"
          aria-pressed={snap.shopMode === "buy"}
          className={snap.shopMode === "buy" ? "active" : ""}
          onClick={() => game.setShopTab("buy")}
        >
          Buy
        </button>
        <button
          type="button"
          aria-pressed={snap.shopMode === "sell"}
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
                onFocus={() => game.setMenuIndex(i)}
                onClick={() => game.previewShopRow(i)}
              >
                <span className="shop-row-main">
                  <span className="shop-row-name"><ItemPicture id={id} />{it.name}</span>
                  <span className="shop-row-desc">{it.desc}</span>
                </span>
                <span className="shop-row-price">
                  <em>
                    <span>{price} cr</span>
                    {snap.shopMode === "buy" ? ` · own ×${owned}` : ` · sell ×${owned}`}
                  </em>
                  {unaffordable ? <span className="shop-row-note">{price - snap.gold} cr short</span> : null}
                  {base !== price ? <span className="shop-row-note">{base - price > 0 ? `Save ${base - price} cr` : `+${price - base} cr loyalty`}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </OverlayPanel>
  );
}

export function TouchPad({ game, variant = "full", dialog, interaction, classic, suspended, singleStep = false }: {
  singleStep?: boolean;
  game: ReliquaryGame;
  variant?: "full" | "dialog";
  dialog: DialogView | null;
  interaction: WorldInteraction | null;
  classic: boolean;
  suspended: boolean;
}) {
  const dialogActive = Boolean(dialog);
  const keyboard = useKeyboardInteractionHint();
  const worldAction = !suspended && !dialog ? interaction : null;
  const inert = suspended && !dialog;
  const heldRef = useRef<Map<string, Set<HoldId>>>(new Map());
  const pressedRef = useRef(new Map<number, { time: number; map: string; x: number; y: number }>());
  const stepStops = useRef(new Set<() => void>());
  const stepSequence = useRef(0);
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
    const pressed = pressedRef.current;
    const stops = stepStops.current;
    const release = () => {
      for (const stop of stops) stop();
      stops.clear();
      pressed.clear();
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
  }, [game, variant, dialogActive, suspended, singleStep]);
  const requestSingleStep = (code: string) => {
    const id = `step-${++stepSequence.current}`;
    const stopRef: { current?: () => void } = {};
    let done = false;
    const stop = requestAccessibleStep(
      () => ({
        canMove: game.canMoveInWorld(),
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
      () => { done = true; if (stopRef.current) stepStops.current.delete(stopRef.current); },
    );
    stopRef.current = stop;
    if (!done) stepStops.current.add(stop);
  };
  const dir = (code: string) => ({
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0 || !game.canMoveInWorld()) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      if (!game.moving && heldRef.current.size === 0 && (!singleStep || (pressedRef.current.size === 0 && !stepStops.current.size))) {
        pressedRef.current.set(event.pointerId, {
          time: event.timeStamp, map: game.mapId, x: game.tx, y: game.ty,
        });
      }
      if (!singleStep) hold(code, event.pointerId, true);
    },
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
      const press = pressedRef.current.get(event.pointerId);
      pressedRef.current.delete(event.pointerId);
      hold(code, event.pointerId, false);
      if (!press || (!singleStep && event.timeStamp - press.time > 140) || heldRef.current.size ||
          game.moving || game.mapId !== press.map || game.tx !== press.x || game.ty !== press.y) return;
      const target = event.currentTarget.getBoundingClientRect();
      if (event.clientX < target.left || event.clientX > target.right ||
          event.clientY < target.top || event.clientY > target.bottom) return;
      // A fast tap can end before the engine samples the held direction.
      requestSingleStep(code);
    },
    onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => {
      pressedRef.current.delete(event.pointerId);
      hold(code, event.pointerId, false);
    },
    onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) => {
      pressedRef.current.delete(event.pointerId);
      hold(code, event.pointerId, false);
    },
    onClick: (event: MouseEvent<HTMLButtonElement>) => {
      // Some touch browsers emit a zero-detail click after pointerup. That
      // tap already owns a step. Keyboard and assistive clicks have no pointer.
      const source = event.nativeEvent;
      if (event.detail === 0 && !("pointerType" in source && source.pointerType)) requestSingleStep(code);
    },
  });
  if (dialog?.kind === "first-pact-confirmation") return null;

  return (
    <div className={`touch touch-${variant}`} inert={inert} role="group" aria-label={dialogActive ? "Dialog controls" : "Movement controls"}>
      {variant === "full" ? (
        <div className="dpad" inert={dialogActive}>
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
        {(dialog?.secondaryLabel || (classic && !dialog)) ? (
          <button key={`back-${dialog?.revision ?? "world"}`} type="button" className="b-btn" aria-label={`B — ${dialog ? dialog.secondaryLabel : "Cancel"}`}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => { if (dialog) game.activateDialogueAction(dialog.revision, "cancel"); }}>
            B
          </button>
        ) : dialog ? <span className="b-btn-placeholder" aria-hidden="true" /> : null}
        {(dialog || classic || worldAction) ? (
          <button key={`action-${dialog?.revision ?? worldAction?.key ?? "world"}`} type="button" className={`a-btn${!classic && worldAction ? " a-btn-context" : ""}`}
            aria-label={dialog ? `A — ${dialog.primaryLabel}` : worldAction ? worldAction.label : "A — Interact"}
            aria-keyshortcuts={worldAction ? "Z Enter" : undefined}
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              if (worldAction) game.activateWorldInteraction(worldAction.key);
              else if (dialog) game.activateDialogueAction(dialog.revision, "confirm");
            }}>
            {!classic && worldAction ? worldAction.verb : "A"}
            {!classic && worldAction && keyboard ? <kbd aria-hidden="true">Z</kbd> : null}
          </button>
        ) : null}
      </div>
    </div>
  );
}
