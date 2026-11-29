import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReliquaryGame } from "../engine";
import type { Snapshot } from "../types";
import { SAVE_RESUMED_MESSAGE } from "../save.ts";
import { getChronicleAchievements } from "../systems/chronicle.ts";
import { objectivePreview } from "../systems/objective.ts";
import {
  getPwaStatus,
  registerReliquaryServiceWorker,
  retryReliquaryUpdate,
  subscribePwaStatus,
  type PwaStatus,
} from "../../pwa/register.ts";
import { useCompanionHealthNotice } from "./exploration/use-companion-health-notice.ts";
import "./app-status.css";

const offlineLabels: Record<PwaStatus, string> = {
  checking: "Checking offline availability…",
  unsupported: "Offline play is unavailable in this browser.",
  preparing: "Download the chapter to play offline.",
  downloading: "Downloading Chapter One for offline play…",
  unavailable: "Reconnect to prepare offline play.",
  ready: "Available offline",
  updating: "An update is ready and will apply when the journey can be saved safely.",
  blocked: "An update is waiting.",
  failed: "Offline play could not be verified. Retry the download when connected.",
};

function usePwaStatus() {
  return useSyncExternalStore(subscribePwaStatus, getPwaStatus, () => "checking" as const);
}

function saveWarning(issue: Snapshot["saveIssue"], pwa: PwaStatus): string | null {
  if (issue === "read-only") return pwa === "blocked"
    ? "Update paused. This tab is read-only. Export your journey before closing it."
    : "This tab is read-only. Export your journey before closing it.";
  if (pwa === "blocked") return "Update paused. The save could not be written. Keep this window open and retry.";
  return issue === "storage" ? "Could not save. Keep this window open and retry, or export a backup." : null;
}

type NoticeProps = { game: ReliquaryGame; snap: Snapshot };
type JourneyNotice = { kind: "achievement" | "objective" | "offline"; message: string };

function useJourneyNotice(snap: Snapshot, mapId: string, pwa: PwaStatus, visible: boolean) {
  const previous = useRef<{
    mode: Snapshot["mode"];
    objective: Snapshot["objective"];
    chronicle: Snapshot["chronicle"];
    initialArrival: number | null;
    achievementIds: ReadonlySet<string>;
    pwa: PwaStatus;
  } | null>(null);
  const shown = useRef<JourneyNotice | null>(null);
  const [notice, setNotice] = useState<JourneyNotice | null>(null);
  const { mode, objective, flags, chronicle, locationArrival } = snap;
  const initialArrival = locationArrival?.initial ? locationArrival.sequence : null;
  const preview = objective ? objectivePreview(flags, mapId) : null;
  useEffect(() => {
    const before = previous.current;
    const achievements = before?.chronicle === chronicle ? null : getChronicleAchievements(chronicle);
    const achievementIds = achievements
      ? new Set(achievements.map(({ id }) => id))
      : before!.achievementIds;
    previous.current = { mode, objective, chronicle, initialArrival, achievementIds, pwa };
    // A load or import initializes the presentation baseline with earned progress.
    if (!before || mode === "title" || mode === "boot" ||
      (initialArrival !== null && before.initialArrival !== initialArrival)) {
      setNotice(null);
      return;
    }
    const unlocked = achievements?.filter(({ id }) => !before.achievementIds.has(id));
    if (unlocked?.length) {
      setNotice({
        kind: "achievement",
        message: unlocked.length === 1
          ? `Chronicle unlocked ${unlocked[0]!.title}.`
          : `${unlocked.length} Chronicle achievements unlocked.`,
      });
    } else if (before.mode !== "title" && before.mode !== "boot" && before.objective !== objective) {
      setNotice((current) => current?.kind === "achievement" ? current : {
        kind: "objective", message: preview ? `Objective updated. ${preview}.` : "Objective completed.",
      });
    } else if (before.pwa === "downloading" && pwa === "ready") {
      setNotice((current) => current ?? { kind: "offline", message: offlineLabels.ready });
    }
  }, [mode, objective, preview, pwa, chronicle, initialArrival]);
  useEffect(() => {
    if (!notice) return;
    const dismiss = () => setNotice((current) => current === notice ? null : current);
    if (!visible) {
      if (shown.current === notice) dismiss();
      return;
    }
    shown.current = notice;
    const timeout = window.setTimeout(dismiss, 3_600);
    return () => window.clearTimeout(timeout);
  }, [visible, notice]);
  return visible ? notice : null;
}

function SaveRecoveryActions({ game, pwa, readOnly, inSettings = false }: {
  game: ReliquaryGame;
  pwa: PwaStatus;
  readOnly: boolean;
  inSettings?: boolean;
}) {
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  return (
    <div className="save-recovery-actions">
      {!readOnly ? (
        <button type="button" className="btn-ghost" onClick={() => {
          if (pwa === "blocked" && !inSettings) retryReliquaryUpdate();
          else if (game.retrySaveWrite()) {
            retryReliquaryUpdate(true);
            requestAnimationFrame(() => {
              const selector = inSettings ? ".overlay-panel-close" : ".game-canvas";
              document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
            });
          }
        }}>Retry save</button>
      ) : null}
      <button type="button" className="btn-ghost" onClick={() => {
        setExportMessage(game.exportGame() ? "Backup file prepared." : "Could not export a backup.");
      }}>Export backup</button>
      {exportMessage ? <p className="save-recovery-export" role="status">{exportMessage}</p> : null}
    </div>
  );
}

/** One transient message at a time. A durable-save failure takes precedence until recovery. */
export function AppStatus({ game, snap, locationNotice = false, showTransientHealth = true }: NoticeProps & {
  locationNotice?: boolean;
  showTransientHealth?: boolean;
}) {
  const pwa = usePwaStatus();
  const warning = saveWarning(snap.saveIssue, pwa);
  const menuOwnsStatus = Boolean(snap.menu || snap.mode === "shop");
  const world = snap.mode === "world";
  const busy = Boolean(snap.menu || snap.dialog || snap.namePrompt || snap.transitionArt ||
    snap.progressionReward || snap.evolutionPresentation || snap.mode === "battle");
  const activity = !locationNotice && snap.mode !== "battle" && !snap.transitionArt && !snap.namePrompt &&
    !snap.progressionReward && !snap.evolutionPresentation ? snap.toast : null;
  const health = useCompanionHealthNotice(snap, showTransientHealth && world && !busy && !warning && !locationNotice);
  const update = !busy && !locationNotice && pwa === "updating" ? offlineLabels.updating : null;
  const journeyNotice = useJourneyNotice(
    snap, game.mapId, pwa, world && !busy && !warning && !health && !activity && !update && !locationNotice,
  );
  if (menuOwnsStatus || snap.mode === "boot" || snap.mode === "title" || snap.mode === "battle") return null;
  if (!snap.progressionSaved && (snap.progressionReward || snap.evolutionPresentation)) return null;
  const message = warning ?? health ?? activity ?? update ?? journeyNotice?.message;
  if (!message) return null;
  const kind = warning ? "save" : health ? "health" : activity ? "activity" : update ? "update" : journeyNotice?.kind;
  return (
    <div className="app-status app-status-backed" data-notice-kind={kind}>
      <p role={warning ? "alert" : "status"}>{message}</p>
      {warning && world && !busy ? (
        <SaveRecoveryActions game={game} pwa={pwa} readOnly={!game.canWriteSave} />
      ) : null}
    </div>
  );
}

/** Battle retains its measured notice slot to keep messages clear of the controls. */
export function BattleActivityStatus({ snap }: { snap: Snapshot }) {
  const pwa = usePwaStatus();
  const warning = saveWarning(snap.saveIssue, pwa);
  if (warning && snap.battle?.reward && !snap.progressionSaved) return null;
  const message = warning ? (snap.saveIssue === "read-only" ? "This tab is read-only." : "Save failed. Retry after battle.") : snap.toast;
  if (!message) return null;
  const variant = message === SAVE_RESUMED_MESSAGE ? " battle-toast-resumed" : "";
  return <p role={warning ? "alert" : "status"} className={`toast battle-toast${variant}`}>{message}</p>;
}

export function TitleOfflineProgress({ worldReady, seed }: { worldReady: boolean; seed: () => Promise<void> }) {
  const status = usePwaStatus();
  const [requested, setRequested] = useState(false);
  const showStatus = status === "downloading" || status === "failed" || status === "unavailable" || (requested && status === "ready");
  const canDownload = status === "preparing" || status === "failed";
  if (!worldReady || (!showStatus && !canDownload)) return null;
  return (
    <div className="title-offline-progress">
      {showStatus ? <span role="status">{offlineLabels[status]}</span> : null}
      {canDownload ? (
        <button className="btn-ghost" type="button" onClick={() => {
          setRequested(true);
          void registerReliquaryServiceWorker(seed);
        }}>
          {status === "failed" ? "Retry offline download" : "Download for offline play"}
        </button>
      ) : null}
    </div>
  );
}

export function OfflineMenuStatus({ game }: { game: ReliquaryGame }) {
  const status = usePwaStatus();
  return (
    <section aria-label="Offline play" className="offline-menu-status">
      <h3>Offline play</h3>
      <p role="status">{offlineLabels[status]}</p>
      {status === "failed" || status === "preparing" ? (
        <button type="button" className="btn-ghost" onClick={() => void registerReliquaryServiceWorker(() => game.seedOfflineArtwork())}>
          {status === "failed" ? "Retry offline download" : "Download for offline play"}
        </button>
      ) : null}
    </section>
  );
}

/** Feedback belongs beside the action when a sheet owns the screen. */
export function MenuActivityStatus({ game, snap }: NoticeProps) {
  const pwa = usePwaStatus();
  const warning = saveWarning(snap.saveIssue, pwa);
  if (warning) {
    return <div className="menu-activity menu-activity-warning">
      <p role="alert">{warning}</p>
      <SaveRecoveryActions game={game} pwa={pwa} readOnly={!game.canWriteSave} inSettings />
    </div>;
  }
  return <p className="menu-activity" role="status" aria-atomic="true">{snap.toast}</p>;
}

export function SaveRecoveryStatus({ game, snap, onlyIssues = false }: NoticeProps & { onlyIssues?: boolean }) {
  const pwa = usePwaStatus();
  const warning = saveWarning(snap.saveIssue, pwa);
  if (!warning && onlyIssues) return null;
  return (
    <section aria-label="Save and recovery" className="save-recovery-status">
      <h3>Save and recovery</h3>
      {warning ? (
        <>
          <p role="alert">{warning}</p>
          <SaveRecoveryActions game={game} pwa={pwa} readOnly={!game.canWriteSave} inSettings />
        </>
      ) : <p>{snap.hasSave ? "A local save is available." : "This journey has no local save yet."}</p>}
    </section>
  );
}
