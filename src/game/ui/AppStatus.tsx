import { useEffect, useState, useSyncExternalStore } from "react";
import type { ReliquaryGame } from "../engine";
import type { Snapshot } from "../types";
import { SAVE_RESUMED_MESSAGE } from "../save.ts";
import {
  getPwaStatus,
  refreshReliquaryOfflineStatus,
  registerReliquaryServiceWorker,
  retryReliquaryUpdate,
  subscribePwaStatus,
  type PwaStatus,
} from "../../pwa/register.ts";
import { FieldMessage, LocationArrivalBanner } from "./exploration/LocationArrivalBanner.tsx";
import { briefMessage, noticeMessage, useExplorationNotice } from "./exploration/use-exploration-notice.ts";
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
  if (issue === "conflict") return "Another journey changed this slot. Export your journey before closing this window.";
  if (issue === "read-only") return pwa === "blocked"
    ? "Update paused. This tab is read-only. Export your journey before closing it."
    : "This tab is read-only. Export your journey before closing it.";
  if (pwa === "blocked") return "Update paused. The save could not be written. Keep this window open and retry.";
  return issue === "storage" ? "Could not save. Keep this window open and retry, or export a backup." : null;
}

type NoticeProps = { game: ReliquaryGame; snap: Snapshot };

function SaveRecoveryActions({ game, pwa, readOnly, inSettings = false, canRetry = true, onImport }: {
  game: ReliquaryGame;
  pwa: PwaStatus;
  readOnly: boolean;
  inSettings?: boolean;
  canRetry?: boolean;
  onImport?: () => void;
}) {
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  return (
    <div className="save-recovery-actions">
      {canRetry && !readOnly ? (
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
        const prepared = game.exportGame();
        if (!onImport) setExportMessage(prepared ? "Backup file prepared." : "Could not export a backup.");
      }}>Export backup</button>
      {onImport ? <button type="button" className="btn-ghost journey-backup-import" disabled={readOnly} onClick={onImport}>Import backup</button> : null}
      {exportMessage ? <p className="save-recovery-export" role="status">{exportMessage}</p> : null}
    </div>
  );
}

/** Keep exploration feedback in one slot. Menus and battles retain their own status. */
export function AppStatus({ game, snap, showTransientHealth = true }: NoticeProps & {
  showTransientHealth?: boolean;
}) {
  const pwa = usePwaStatus();
  const warning = saveWarning(snap.saveIssue, pwa);
  const world = snap.mode === "world";
  const busy = Boolean(snap.menu || snap.dialog || snap.namePrompt || snap.transitionArt ||
    snap.progressionReward || snap.evolutionPresentation);
  const playable = world && !busy;
  const notice = useExplorationNotice(snap, game.mapId, pwa, playable && !warning, showTransientHealth);
  if (!world || snap.menu || (!snap.progressionSaved && (snap.progressionReward || snap.evolutionPresentation))) return null;
  if (notice && "arrival" in notice) {
    return <LocationArrivalBanner game={game} mapId={game.mapId} arrival={notice.arrival} durationMs={notice.remainingMs} />;
  }
  const update = playable && pwa === "updating" ? offlineLabels.updating : null;
  const message = warning ?? (notice ? noticeMessage(notice) : null) ?? update;
  if (!message) return null;
  if (!warning) {
    return <FieldMessage game={game} kind={notice?.kind ?? "update"} message={message}
      brief={notice ? briefMessage(notice) : "Update ready"} />;
  }
  // Keep actionable warnings stationary while someone uses the controls.
  return (
    <div className="app-status app-status-backed" data-notice-kind="save">
      <p role="alert">{message}</p>
      {playable ? (
        <SaveRecoveryActions game={game} pwa={pwa} readOnly={!game.canWriteSave} />
      ) : null}
    </div>
  );
}

/** Battle retains its measured notice slot to keep messages clear of the controls. */
export function BattleActivityStatus({ snap }: { snap: Snapshot }) {
  const pwa = usePwaStatus();
  const warning = saveWarning(snap.saveIssue, pwa);
  if (warning && (snap.battle?.phase === "win" || snap.battle?.wakeApplied) && !snap.progressionSaved) return null;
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

export function OfflineMenuStatus({ game, title = "Offline play" }: { game: ReliquaryGame; title?: string }) {
  const status = usePwaStatus();
  useEffect(() => { void refreshReliquaryOfflineStatus(); }, []);
  return (
    <section aria-label="Offline play" className="offline-menu-status">
      <h3>{title}</h3>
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

export function SaveRecoveryStatus({ game, snap, onlyIssues = false, onImport }: NoticeProps & {
  onlyIssues?: boolean;
  onImport?: () => void;
}) {
  const pwa = usePwaStatus();
  const warning = saveWarning(snap.saveIssue, pwa);
  if (!warning && onlyIssues) return null;
  const title = onImport ? "Save & backup" : "Save and recovery";
  return (
    <section aria-label={title} className="save-recovery-status">
      <h3>{title}</h3>
      {warning
        ? <p role="alert">{warning}</p>
        : <p>{snap.saveSessionOnly ? "Playing for this session. Export your progress before closing." : snap.hasSave ? "A local save is available." : "This journey has no local save yet."}</p>}
      {warning || onImport ? (
        <SaveRecoveryActions
          game={game}
          pwa={pwa}
          readOnly={!game.canWriteSave}
          canRetry={Boolean(warning)}
          onImport={onImport}
          inSettings
        />
      ) : null}
      {onImport ? <p role="status" aria-atomic="true">{snap.toast}</p> : null}
    </section>
  );
}
