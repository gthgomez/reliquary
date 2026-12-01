import type { LocationArrival } from "../../types.ts";

const discoveryLabels = {
  settlement: "Settlement reached",
  route: "Route found",
  region: "Region discovered",
  hidden: "Location discovered",
} as const;

export function LocationArrivalBanner({ arrival, durationMs }: { arrival: LocationArrival; durationMs: number }) {
  const majorDiscovery = arrival.discoveryKind === "region" || arrival.discoveryKind === "hidden";
  return (
    <div className={`location-arrival${majorDiscovery ? " is-major-discovery" : ""}`} role="status" aria-live="polite" aria-atomic="true">
      <div
        className="location-arrival-banner"
        key={arrival.sequence}
        data-location={arrival.mapId}
        style={{ animationDuration: `${durationMs}ms` }}
      >
        <span className="location-arrival-name">{arrival.name}</span>
        <span className="location-arrival-detail">{arrival.discoveryKind ? discoveryLabels[arrival.discoveryKind] : arrival.region}</span>
      </div>
    </div>
  );
}
