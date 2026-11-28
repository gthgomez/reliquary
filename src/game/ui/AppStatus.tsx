import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getPwaStatus, registerReliquaryServiceWorker, subscribePwaStatus, type PwaStatus } from "../../pwa/register.ts";
import "./app-status.css";

const labels: Record<PwaStatus, string> = {
  checking: "Checking offline availability…",
  unsupported: "Offline play unavailable in this browser.",
  preparing: "Preparing offline play…",
  downloading: "Downloading Chapter One for offline play…",
  unavailable: "Offline preparation is temporarily unavailable. Reconnect to resume.",
  ready: "Available offline",
  updating: "Updating…",
  blocked: "Update paused — the save could not be written. This session is kept; make storage available and it will retry.",
  failed: "Offline play not verified. Retry the download when connected.",
};

const READY_NOTICE_MS = 4_000;

function usePwaStatus() {
  return useSyncExternalStore(subscribePwaStatus, getPwaStatus, () => "checking" as const);
}

export function AppStatus({ showReadyToast = true, showDownloadProgress = true }: {
  showReadyToast?: boolean;
  showDownloadProgress?: boolean;
} = {}) {
  const status = usePwaStatus();
  const previous = useRef(status);
  const [showNotice, setShowNotice] = useState(false);
  useEffect(() => {
    const justInstalled = previous.current === "downloading" && status === "ready";
    previous.current = status;
    if (status !== "ready" || !showReadyToast) {
      setShowNotice(false);
      return;
    }
    if (!justInstalled) return;
    setShowNotice(true);
    const timeout = window.setTimeout(() => setShowNotice(false), READY_NOTICE_MS);
    return () => window.clearTimeout(timeout);
  }, [status, showReadyToast]);

  if (status === "checking" || status === "unsupported" || status === "preparing" ||
    (!showDownloadProgress && (status === "downloading" || status === "failed" || status === "unavailable")) ||
    (status === "ready" && !(showReadyToast && showNotice))) return null;
  return <p className="app-status app-status-backed" role="status">{labels[status]}</p>;
}

export function TitleOfflineProgress({ worldReady, seed }: { worldReady: boolean; seed: () => Promise<void> }) {
  const status = usePwaStatus();
  const showStatus = status === "downloading" || status === "failed" || status === "unavailable";
  return (
    <div className="title-offline-progress">
      <span role="status">{worldReady && showStatus ? labels[status] : null}</span>
      {worldReady && (status === "preparing" || status === "failed") ? (
        <button className="btn-ghost" type="button" onClick={() => void registerReliquaryServiceWorker(seed)}>
          {status === "failed" ? "Retry offline download" : "Download for offline play"}
        </button>
      ) : null}
    </div>
  );
}

export function OfflineMenuStatus() {
  const status = usePwaStatus();
  return (
    <div className="offline-menu-status">
      <span role="status">{labels[status]}</span>
      {status === "failed" ? (
        <button type="button" className="btn-ghost" onClick={() => void registerReliquaryServiceWorker()}>Retry offline download</button>
      ) : null}
    </div>
  );
}
