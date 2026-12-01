import { LOCATION_DESCRIPTIONS } from "../../maps/location-descriptions.ts";
import type { LocationArrival } from "../../types.ts";

const discoveryLabels = {
  settlement: "Settlement reached",
  route: "Route found",
  region: "Region discovered",
  hidden: "Location discovered",
} as const;

export function LocationArrivalBanner({ arrival, durationMs }: { arrival: LocationArrival; durationMs: number }) {
  const description = LOCATION_DESCRIPTIONS[arrival.mapId] ?? arrival.region;
  const discoveryLabel = arrival.discoveryKind ? discoveryLabels[arrival.discoveryKind] : undefined;

  return (
    <div className="location-arrival" role="status" aria-live="polite" aria-atomic="true">
      <div
        className="location-arrival-banner"
        key={arrival.sequence}
        data-location={arrival.mapId}
        style={{ animationDuration: `${durationMs}ms` }}
      >
        <span className="location-arrival-name">{arrival.name}</span>
        <span className="location-arrival-description">{description}</span>
        {discoveryLabel ? <span className="sr-only">{discoveryLabel}</span> : null}
      </div>
    </div>
  );
}
