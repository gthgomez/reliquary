import type { SceneArtStatus } from "../types.ts";

export function SceneArtProgress({ art, label, onRetry, onCancel }: {
  art: SceneArtStatus | null;
  label: string;
  onRetry: () => void;
  onCancel?: () => void;
}) {
  const ready = Boolean(art?.total && art.ready === art.total);
  const percent = art?.total ? Math.round(art.ready * 100 / art.total) : 0;
  return (
    <div className="title-save-recovery scene-art-progress">
      <p role="status">
        {art?.failed ? "Some scene art could not be loaded. Your journey is safe."
          : art?.recovering ? "Reconnecting to download scene art…"
            : ready ? "Ready to play"
              : label}
      </p>
      {art && !ready && !art.failed ? (
        <div className="load-bar" role="progressbar" aria-label="Scene art loading" aria-valuemin={0} aria-valuemax={art.total} aria-valuenow={art.ready}>
          <div className="load-fill" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {art?.failed ? (
        <>
          <button type="button" className="btn-ghost" onClick={onRetry}>Retry scene art</button>
          <details className="scene-art-details">
            <summary>Download details</summary>
            <ul>
              {art.remaining.map(({ url, attempts, reason, phase, status }) => (
                <li key={url}>{url} · {reason ?? phase}{status ? ` (${status})` : ""} · {attempts} {attempts === 1 ? "attempt" : "attempts"}</li>
              ))}
            </ul>
          </details>
        </>
      ) : null}
      {onCancel ? <button type="button" className="btn-ghost" onClick={onCancel}>Stay here</button> : null}
    </div>
  );
}
