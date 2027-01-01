import { fieldControls, subscribeControls, FIELD_DEFAULT } from "./ui/field-controls.ts";
import "./ui/field-controls.css";
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ReliquaryGame, TILE } from "./engine";
import {
  DialogBox,
  NamePrompt,
  MenuPanel,
  ShopPanel,
  TitleScreen,
  TouchPad,
  VictoryScreen,
} from "./ui/Overlays";
import { IllustrationProvider } from "./ui/components/Illustration.tsx";
import { BattleRewardPanel } from "./ui/progression/BattleRewardPanel.tsx";
import { EvolutionModal } from "./ui/components/EvolutionModal.tsx";
import { BattleHud } from "./ui/battle/BattleHud.tsx";
import { AppStatus } from "./ui/AppStatus";
import { battleSubmenuRootClass } from "./ui/battle-chrome.ts";
import { observeUiSafeTop, UI_SAFE_TOP_CSS_VAR } from "./ui/ui-geometry.ts";
import { isSoundMutedStored, isUiModalOpen, shouldShowDialogTouch, shouldShowExplorationTouch } from "./ui/ui-chrome.ts";
import { observeReliquaryOfflineStatus, registerReliquaryServiceWorker, setUpdateGuard } from "../pwa/register.ts";
import type { ReliquaryHandle, Snapshot } from "./types.ts";
import { setMuted } from "./audio.ts";
import { SceneArtProgress } from "./ui/SceneArtProgress.tsx";
import { isElderhallCandidateBuild } from "./build-flags.ts";
import { panoramaFor, surroundFor } from "./render/scene-art.ts";
import { isNight } from "./world/world-time.ts";
import { isInteriorRoom } from "./render/room-visual.ts";
import { acquireSaveSession } from "./save-session.ts";
import { attachEconomyProbes } from "reliquary-economy-probes";
import { attachBattleUiBrowserHooks } from "reliquary-battle-browser-probes";
import type { RandomSource } from "./rng.ts";
import { ExplorationHud } from "./ui/exploration/ExplorationHud.tsx";
import { DEFAULT_EXPLORATION_HUD, getExplorationHudPreferences, subscribeExplorationHudPreferences } from "./ui/exploration/hud-preferences.ts";
import { InteractionPrompt } from "./ui/InteractionPrompt";

declare const __RELIQUARY_BROWSER_TEST__: boolean;
declare const __RELIQUARY_AGES_PREVIEW__: boolean;

declare global {
  interface Window {
    __reliquaryJourneyRandom?: RandomSource;
  }
}

const AgesPreviewPanel = __RELIQUARY_AGES_PREVIEW__
  ? lazy(() => import("./preview/AgesPreviewPanel.tsx"))
  : null;

export function GameApp() {
  const partnerTap = useRef<{ key: string; id: number; x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const applyLayoutRef = useRef<(() => void) | null>(null);
  const topStackRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const askedImport = useRef(0);
  const importVisit = useRef<symbol | null>(null);
  const importConfirmationOpened = useRef(false);
  const agesPreviewEnabled =
    AgesPreviewPanel !== null &&
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("ages-preview") === "1";
  const [g] = useState(() => new ReliquaryGame(
    agesPreviewEnabled
      ? { readOnlySaveSource: { getItem: (key) => localStorage.getItem(`ages-preview:${key}`) } }
      : __RELIQUARY_BROWSER_TEST__ && typeof window !== "undefined" && window.__reliquaryJourneyRandom
        ? { random: window.__reliquaryJourneyRandom }
        : undefined,
  ));
  const snap = useSyncExternalStore(g.subscribe, g.getSnapshot, g.getSnapshot);
  const hudPreferences = useSyncExternalStore(
    subscribeExplorationHudPreferences, getExplorationHudPreferences, () => DEFAULT_EXPLORATION_HUD,
  );

  useEffect(() => {
    if (snap.importTicket > askedImport.current) {
      askedImport.current = snap.importTicket;
      fileRef.current?.click();
    }
  }, [snap.importTicket]);
  useLayoutEffect(() => {
    importVisit.current = snap.menu === "settings" && snap.mode === "world" ? Symbol() : null;
    return () => { importVisit.current = null; };
  }, [snap.menu, snap.mode]);

  // Called synchronously from the Import menu item's own click handler: a
  // programmatic click must run inside the user gesture or Safari drops it.
  const openImportPicker = () => {
    // Consume the upcoming ticket so the effect above does not click again.
    askedImport.current = g.getSnapshot().importTicket + 1;
    fileRef.current?.click();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas) return;
    // Hand the player their save as a file, so a cleared browser or a new
    // device is not the end of the story.
    g.exportFile = (name, text) => {
      let url: string | null = null;
      try {
        url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        return true;
      } catch {
        return false;
      } finally {
        if (url) {
          const revoke = url;
          setTimeout(() => URL.revokeObjectURL(revoke), 10_000);
        }
      }
    };
    void g.boot(canvas);
    // Restore the persisted sound preference before any gesture can unlock
    // audio, so a muted session stays muted from the first sound (S16).
    setMuted(isSoundMutedStored());
    let saveSession: { release: () => void } | null = null;
    let disposed = false;
    if (!agesPreviewEnabled) {
      // Web-Locks browsers start write-blocked: an acquisition that is still
      // pending must never authorize durable writes. The documented fallback
      // for browsers without Web Locks keeps writes allowed (no cross-tab
      // safety is claimed for that path).
      g.setSaveWriteAllowed(false);
      void acquireSaveSession().then(({ result, session }) => {
        if (disposed) {
          // Unmounted before the lock resolved: release it immediately so a
          // later tab is not locked out by a document that is already gone.
          session?.release();
          return;
        }
        saveSession = session;
        if (result === "denied") {
          g.setSaveWriteAllowed(false, "This tab could not acquire write access and is read-only.");
        } else {
          g.setSaveWriteAllowed(true);
        }
      });
    }
    // A new build applies itself by reloading, but only at a calm moment and
    // only after a successful flush: a failed or throwing required save vetoes
    // the reload (see register.ts) so unflushed live changes are never lost.
    const updateWouldInterrupt = (s: Snapshot) => Boolean(
      s.mode === "battle" || s.mode === "shop" || s.dialog?.commits || s.namePrompt ||
      s.progressionReward || s.evolutionPresentation || (!s.progressionSaved && !s.saveSessionOnly) ||
      (s.transitionArt && !s.transitionArt.failed),
    );
    setUpdateGuard({
      canReloadNow: () => {
        const s = g.getSnapshot();
        return (s.mode === "title" || s.mode === "world" || s.mode === "victory") &&
          !s.dialog && !s.menu && !updateWouldInterrupt(s);
      },
      canForceReload: () => !updateWouldInterrupt(g.getSnapshot()),
      beforeReload: () => {
        const mode = g.getSnapshot().mode;
        if (mode === "title" || mode === "boot" || mode === "battle") return "clean";
        // A denied writer cannot make the required save durable: report the
        // failure (no toast — the blocked status is the persistent surface).
        if (!g.canWriteSave) return "failed";
        return g.persist() ? "flushed" : "failed";
      },
    });
    if (!agesPreviewEnabled) observeReliquaryOfflineStatus();
    const reliquaryHandle: ReliquaryHandle = {
      confirm: g.confirm,
      cancel: g.cancel,
      startNew: () => g.startNew(),
      openMenu: () => g.toggleMenu(),
      ...(__RELIQUARY_BROWSER_TEST__ ? { canWriteSave: () => g.canWriteSave } : {}),
    };
    attachEconomyProbes(reliquaryHandle, g);
    attachBattleUiBrowserHooks(reliquaryHandle, g, __RELIQUARY_BROWSER_TEST__);
    window.__reliquary = reliquaryHandle;
    const apply = () => {
      if (!stage) return;
      const r = stage.getBoundingClientRect();
      const cs = getComputedStyle(stage);
      const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      const devicePortrait = typeof window.matchMedia === "function"
        ? window.matchMedia("(orientation: portrait)").matches
        : window.innerHeight >= window.innerWidth;
      const cottageFrame = cs.getPropertyValue("--fit-cottage").trim() === "1";
      const wideWorld = cs.getPropertyValue("--fit-wide-world").trim() === "1";
      g.layout(Math.max(0, r.width - padX), Math.max(0, r.height - padY), devicePortrait, cottageFrame, wideWorld);
    };
    applyLayoutRef.current = apply;
    apply();
    const ro = new ResizeObserver(apply);
    if (stage) ro.observe(stage);
    return () => {
      disposed = true;
      applyLayoutRef.current = null;
      ro.disconnect();
      saveSession?.release();
      setUpdateGuard(null);
      g.exportFile = null;
      g.destroy();
      if (window.__reliquary?.confirm === g.confirm) delete window.__reliquary;
    };
    // boot once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inPlayableWorld = snap.mode === "world" && !snap.dialog;
  const titleReady = Boolean(snap.titleArt?.total && snap.titleArt.ready === snap.titleArt.total);
  useEffect(() => {
    if (agesPreviewEnabled) return;
    // A cached launch may check for updates at the title. A fresh download
    // waits for gameplay or an explicit offline request from the title.
    if ("serviceWorker" in navigator && navigator.serviceWorker.controller) {
      if (titleReady || inPlayableWorld) void registerReliquaryServiceWorker();
      return;
    }
    if (!inPlayableWorld) return;
    const timer = window.setTimeout(() => {
      void registerReliquaryServiceWorker(() => g.seedOfflineArtwork());
    }, 700);
    return () => window.clearTimeout(timer);
  }, [agesPreviewEnabled, inPlayableWorld, titleReady, g]);

  const playing =
    snap.mode === "world" ||
    snap.mode === "shop" ||
    snap.mode === "battle" ||
    !!snap.dialog ||
    !!snap.menu;
  const uiModal = isUiModalOpen(snap);
  const transition = snap.transitionArt;
  const recoveredReward = snap.mode === "world" && !snap.dialog && !snap.namePrompt ? snap.progressionReward : null;
  const evolution = snap.mode === "world" && !snap.dialog && !snap.namePrompt ? snap.evolutionPresentation : null;
  const progressionOverlay = !transition && Boolean(recoveredReward || evolution);
  const naming = !!snap.namePrompt || progressionOverlay;
  const classicTouch = hudPreferences.classicController;
  const controls = useSyncExternalStore(subscribeControls, fieldControls, () => FIELD_DEFAULT);
  const showHudBar = playing && snap.mode !== "battle";
  const clearExploration = inPlayableWorld && !uiModal && !naming && !transition;
  const reserveHudSpace = clearExploration && (hudPreferences.mode !== "immersive" || hudPreferences.trackObjective && Boolean(snap.objective));
  const immersiveControls = clearExploration && hudPreferences.mode === "immersive" && isElderhallCandidateBuild();
  const showExplorationTouch = !transition && !naming && shouldShowExplorationTouch(snap, classicTouch);
  const showDialogTouch = !transition && !naming && !isElderhallCandidateBuild() && shouldShowDialogTouch(snap, classicTouch);
  // Keep the exploration layout even when the field note replaces the controls.
  const fieldNote = snap.dialog?.kind === "sign" || snap.dialog?.kind === "chest";
  const showTouch = showExplorationTouch || showDialogTouch;
  const mapId = g.mapId;
  const cottage = mapId === "home" && snap.mode === "world";
  const interior = (snap.mode === "world" || snap.mode === "shop") && isInteriorRoom(mapId);
  const dialogActive = !!snap.dialog;
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const codexBackRef = useRef<(() => void) | null>(null);
  const modalTriggerRef = useRef<"menu-btn" | "objective-btn" | "shortcut" | null>(null);
  const modalKeyboardTriggerRef = useRef(false);
  const restoringPassiveHudRef = useRef(false);
  const pointerHudFocusRef = useRef(false);
  const wasUiModal = useRef(false);
  const prevPlayModeRef = useRef(snap.mode);

  const focusExplorationSurface = () => {
    canvasRef.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      const target = event.target;
      pointerHudFocusRef.current = target instanceof HTMLElement && Boolean(target.closest(".hud"));
      if (target instanceof HTMLElement && target.closest(".hud") == null) {
        const menuBtn = menuButtonRef.current;
        const objBtn = document.querySelector<HTMLButtonElement>(".hud-objective-btn");
        if (menuBtn) menuBtn.dataset.hudFocusMode = "passive";
        if (objBtn) objBtn.dataset.hudFocusMode = "passive";
      }
    };
    const onTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      pointerHudFocusRef.current = false;
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onTab, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onTab, true);
    };
  }, []);

  // Stage padding and adaptive eligibility change with the current screen and
  // map, even when the stage's outer border box does not resize.
  useLayoutEffect(() => {
    applyLayoutRef.current?.();
  }, [snap.mode, snap.menu, dialogActive, naming, mapId, controls.closeCamera]);

  // A consumable's last use removes its button without changing the menu.
  const packRows = snap.menu === "items" ? g.usableItems().length : 0;
  useLayoutEffect(() => {
    const returningFromImport = !dialogActive && importConfirmationOpened.current;
    if (returningFromImport) importConfirmationOpened.current = false;
    if (uiModal) {
      const firstOpen = !wasUiModal.current;
      const openAtObjective = firstOpen && modalTriggerRef.current === "objective-btn";
      const openAtSummary = firstOpen && modalTriggerRef.current === "menu-btn" && !modalKeyboardTriggerRef.current;
      if (!wasUiModal.current && !modalTriggerRef.current) {
        modalTriggerRef.current = "shortcut";
        modalKeyboardTriggerRef.current = false;
      }
      wasUiModal.current = true;
      const focusPanel = () => {
        const panel = document.querySelector<HTMLElement>(".overlay-panel");
        if (!panel || panel.contains(document.activeElement)) return;
        if (returningFromImport && snap.menu === "settings") {
          const importButton = panel.querySelector<HTMLButtonElement>(".journey-backup-import:not(:disabled)");
          if (importButton) {
            importButton.focus({ preventScroll: true });
            return;
          }
        }
        // Keep the place and objective in view when opening with a pointer.
        // First-row focus would scroll past them on short and enlarged layouts.
        if ((openAtSummary || openAtObjective) && snap.menu === "root") {
          panel.querySelector<HTMLElement>(".overlay-panel-close")?.focus({ preventScroll: true });
          if (openAtObjective) {
            const objective = panel.querySelector<HTMLElement>(".lantern-objective");
            const body = objective?.closest<HTMLElement>(".overlay-panel-body");
            if (objective && body) {
              body.scrollTop += objective.getBoundingClientRect().top - body.getBoundingClientRect().top;
            }
          }
          return;
        }
        // The selected action is below the full dossier. Read the overview
        // before scrolling to any action that spends crowns or moves a partner.
        if (snap.cardMenu?.uid) {
          const tab = panel.querySelector<HTMLElement>('.rq-tab-strip [aria-selected="true"]');
          if (tab) {
            tab.focus({ preventScroll: true });
            const body = tab.closest<HTMLElement>(".overlay-panel-body");
            if (body) body.scrollTop = 0;
            return;
          }
        }
        // S09: actual focus starts on the engine's visible selection, so
        // Enter/Space act on the highlighted row. A companion hidden by a
        // filter returns focus to the active view.
        const activeRow = panel.querySelector<HTMLButtonElement>(
          ".menu-list button.active, .shop-list button.active, [data-companion-selected='true']",
        );
        if (activeRow && !activeRow.disabled) {
          // The shared panel reveals focused rows within its scrolling body.
          activeRow.focus({ preventScroll: true });
          return;
        }
        const currentView = panel.querySelector<HTMLElement>('.companion-management-nav [aria-current="page"]');
        (currentView ?? panel.querySelector<HTMLElement>(".overlay-panel-close"))?.focus({ preventScroll: true });
      };
      // A nested sheet can replace the focused element. Restore panel focus
      // during the commit so Back cannot leave the document owning input.
      if (!firstOpen) {
        focusPanel();
        return;
      }
      const frame = requestAnimationFrame(focusPanel);
      return () => cancelAnimationFrame(frame);
    }
    if (!wasUiModal.current) {
      if (prevPlayModeRef.current === "battle" && snap.mode === "world" && !dialogActive && !naming) {
        focusExplorationSurface();
      }
      prevPlayModeRef.current = snap.mode;
      return;
    }
    wasUiModal.current = false;
    prevPlayModeRef.current = snap.mode;
    const trigger = modalTriggerRef.current;
    const keyboardOpened = modalKeyboardTriggerRef.current;
    const closeKind = g.menuCloseKind;
    modalTriggerRef.current = null;
    modalKeyboardTriggerRef.current = false;
    // Restore on the close commit so a later frame cannot undo native Tab.
    if (trigger === "shortcut" || closeKind === "action" || closeKind === "toggle") {
      focusExplorationSurface();
      return;
    }
    const target = trigger === "objective-btn"
      ? document.querySelector<HTMLButtonElement>(".hud-objective-btn")
      : menuButtonRef.current;
    if (!target) {
      focusExplorationSurface();
      return;
    }
    restoringPassiveHudRef.current = !keyboardOpened;
    target.dataset.hudFocusMode = keyboardOpened ? "active" : "passive";
    target.focus({ preventScroll: true });
    restoringPassiveHudRef.current = false;
  // cardMenu?.uid: a nested sheet swaps panels without changing menu/mode,
  // and a transfer can move the focused companion into a different list.
  }, [uiModal, snap.menu, snap.mode, snap.cardMenu?.uid, snap.party.length, snap.box.length, packRows, dialogActive, naming, g]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const stack = topStackRef.current;
    if (!stage || !stack) return;
    const viewport = stage.querySelector<HTMLElement>(".viewport");
    if (!viewport) return;
    if (!reserveHudSpace && !immersiveControls) {
      viewport.style.setProperty(UI_SAFE_TOP_CSS_VAR, "0");
      return;
    }
    const controls = immersiveControls ? Array.from(stack.querySelectorAll<HTMLElement>(".hud-menu, .hud-chip")) : [];
    return observeUiSafeTop(viewport, stack, ...controls);
  }, [reserveHudSpace, immersiveControls]);

  const surround = isElderhallCandidateBuild() && (snap.mode === "world" || snap.mode === "shop")
    ? surroundFor(mapId) : undefined;
  return (
    <div
      data-pad-side={controls.rightHand ? "right" : "left"}
      className={`game-root${showTouch || fieldNote ? " has-touch" : ""}${showExplorationTouch || fieldNote ? " has-explore-touch" : ""}${showDialogTouch ? " has-dialog-touch" : ""}${classicTouch ? " classic-touch" : ""}${cottage ? " is-cottage" : ""}${interior ? " is-interior" : ""}${uiModal ? " is-ui-modal" : ""}${fieldNote ? " is-field-note" : snap.dialog ? " is-dialog" : ""}${snap.dialog?.portraitKey ? " is-dialog-portrait" : ""}${snap.mode === "battle" ? " is-battle" : ""}${battleSubmenuRootClass(snap.battle?.phase)}`}
      data-world-map={snap.mode === "world" ? mapId : undefined}
      data-clear-edge={snap.clearEdge}
      data-surround={surround}
      data-panorama={surround && panoramaFor(mapId)}
      data-night={surround === "canopy" && isNight(snap.worldMinutes) ? true : undefined}
    >
      <IllustrationProvider lookup={isElderhallCandidateBuild() ? key => g.imageSource(key) : undefined}>
      <div className="stage" ref={stageRef}>
        <div
          className="viewport"
          inert={progressionOverlay}
          style={{
            ["--scene-width" as string]: `${snap.cssW || snap.viewW * TILE}px`,
            ["--scene-height" as string]: `${snap.cssH || snap.viewH * TILE}px`,
            ["--ar" as string]: String(snap.viewW / snap.viewH),
            ["--ui-safe-top-px" as string]: "0",
          }}
        >
          <canvas
            ref={canvasRef}
            tabIndex={-1}
            className={`game-canvas ${snap.mode === "title" || snap.mode === "boot" || snap.mode === "victory" ? "is-hidden" : ""}`}
            onPointerDown={event => {
              partnerTap.current = null;
              if (snap.mode !== "world" || uiModal || dialogActive || naming) return;
              focusExplorationSurface();
              if (!event.isPrimary || event.button !== 0) return;
              const key = g.partnerActionAt(event.clientX, event.clientY);
              if (key) partnerTap.current = { key, id: event.pointerId, x: event.clientX, y: event.clientY };
            }}
            onPointerCancel={() => { partnerTap.current = null; }}
            onPointerMove={event => {
              const tap = partnerTap.current;
              if (tap && Math.hypot(tap.x - event.clientX, tap.y - event.clientY) > 10) partnerTap.current = null;
            }}
            onPointerUp={event => {
              const tap = partnerTap.current;
              partnerTap.current = null;
              if (tap && tap.id === event.pointerId && Math.hypot(tap.x - event.clientX, tap.y - event.clientY) <= 10 &&
                g.partnerActionAt(event.clientX, event.clientY) === tap.key) g.activateWorldInteraction(tap.key);
            }}
          />
          {uiModal ? (
            <div
              className="ui-scrim"
              aria-hidden
              onClick={() => (codexBackRef.current ?? g.cancel)()}
              onPointerDown={(event) => event.preventDefault()}
            />
          ) : null}
          {/* Persistent HUD chrome alone participates in camera relief. */}
          <div className={`top-stack${uiModal ? " top-stack-dormant" : ""}`} ref={topStackRef} inert={uiModal || Boolean(transition)}>
            {showHudBar ? (
              <ExplorationHud
                snap={snap}
                mapId={mapId}
                preferences={hudPreferences}
                menuButtonRef={menuButtonRef}
                dormant={uiModal || dialogActive || naming}
                onHudFocus={(button) => {
                  if (restoringPassiveHudRef.current || pointerHudFocusRef.current) {
                    button.dataset.hudFocusMode = "passive";
                  } else {
                    button.dataset.hudFocusMode = "active";
                  }
                }}
                onMenu={(event) => {
                  modalTriggerRef.current = "menu-btn";
                  modalKeyboardTriggerRef.current = event.detail === 0 || event.currentTarget.dataset.hudFocusMode === "active";
                  g.toggleMenu();
                }}
                onObjectiveMenu={(event) => {
                  modalTriggerRef.current = "objective-btn";
                  modalKeyboardTriggerRef.current = event.detail === 0 || event.currentTarget.dataset.hudFocusMode === "active";
                  g.toggleMenu();
                }}
              />
            ) : null}
          </div>
          <AppStatus game={g} snap={snap} showTransientHealth={hudPreferences.mode === "immersive"} />
          <InteractionPrompt interaction={snap.interaction} visible={clearExploration} classic={classicTouch} onActivate={g.activateWorldInteraction} />
          {snap.mode === "battle" ? <BattleHud game={g} snap={snap} /> : null}
          {snap.dialog ? <DialogBox dialog={snap.dialog} game={g} /> : null}
          {snap.menu ? (
            <div inert={Boolean(transition)}>
              <MenuPanel game={g} snap={snap} onImportActivate={openImportPicker} codexBackRef={codexBackRef} />
            </div>
          ) : null}
          {transition ? (
            <div className="scene-transition">
              <SceneArtProgress
                art={transition}
                label={`Preparing ${transition.label === "encounter" ? "the encounter" : transition.label}…`}
                onRetry={() => void g.retryWorldAssets()}
                onCancel={transition.canCancel ? () => g.cancelSceneTransition() : undefined}
              />
            </div>
          ) : null}
          {snap.mode === "shop" ? <ShopPanel game={g} snap={snap} /> : null}
        </div>
        {!transition && snap.namePrompt ? <NamePrompt key={snap.namePrompt.uid} game={g} prompt={snap.namePrompt} /> : null}
        {!transition && evolution ? (
          <EvolutionModal flags={snap.flags} evolution={evolution} saved={snap.progressionSaved} imageSource={(id) => g.imageSource(`sprite_${id}`)}
            onCommit={() => g.commitEvolution()} onDismiss={() => g.dismissEvolutionNotice()} onRetry={() => g.retryProgressionSave()} />
        ) : null}
        {!transition && recoveredReward && !evolution ? (
          <div className="rq-evo-backdrop" role="dialog" aria-modal="true" aria-label="Progression rewards">
            <div className="rq-recovered-reward">
              <BattleRewardPanel reward={recoveredReward} speed={snap.battleSpeed} saved={snap.progressionSaved}
                readOnly={!g.canWriteSave} conflict={snap.saveIssue === "conflict"} sessionOnly={snap.saveSessionOnly}
                onContinue={() => g.dismissProgressionReward()} onRetry={() => g.retryProgressionSave()}
                onExport={() => g.exportRecovery()} onContinueSessionOnly={() => g.continueSessionOnly()}
                onEvolve={(uid) => g.requestEvolution(uid)} />
            </div>
          </div>
        ) : null}
        {snap.mode === "title" ? <TitleScreen game={g} snap={snap} /> : null}
        {snap.mode === "victory" ? <VictoryScreen game={g} /> : null}
        <input
          ref={fileRef}
          className="save-file-input"
          type="file"
          accept="application/json,.json"
          aria-label="Import a Reliquary save file"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            const visit = importVisit.current;
            if (!file || !visit) return;
            const ticket = g.getSnapshot().importTicket;
            const slot = g.journeySlot;
            const canFinishRead = () =>
              importVisit.current === visit && g.journeySlot === slot &&
              g.getSnapshot().importTicket === ticket;
            // A full journal and a large collection can both occur in a genuine export.
            // Ask before allocating an unusually large file and retain the replacement consent below.
            if (file.size > 8 * 1024 * 1024 &&
                !window.confirm(`Read this ${Math.ceil(file.size / 1024 / 1024)} MiB save file?`)) return;
            void file
              .text()
              .catch(() => {
                if (canFinishRead()) g.toastMsg("Could not read that save file.");
                return null;
              })
              .then((text) => {
                if (text != null && canFinishRead() && g.importGame(text, { confirm: true })) {
                  importConfirmationOpened.current = true;
                }
              });
          }}
        />
      </div>
      </IllustrationProvider>
      {agesPreviewEnabled && AgesPreviewPanel ? (
        <Suspense fallback={null}>
          <AgesPreviewPanel game={g} inBattle={snap.mode === "battle"} />
        </Suspense>
      ) : null}
      {showTouch ? (
        <TouchPad
          singleStep={controls.singleStep}
          game={g}
          variant={showDialogTouch && !showExplorationTouch ? "dialog" : "full"}
          dialog={snap.dialog}
          interaction={snap.interaction}
          classic={classicTouch}
          suspended={uiModal || naming || Boolean(transition) || snap.mode !== "world"}
        />
      ) : null}
    </div>
  );
}
