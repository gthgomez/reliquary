import { useLayoutEffect, useRef, useState } from "react";
import type { LocationArrival } from "../../types.ts";

const REVISIT_DELAY_MS = 10_000;
const ARRIVAL_DURATION_MS = 3_000;
const DISCOVERY_DURATION_MS = 4_200;

export function LocationArrivalBanner({ arrival, visible, onPresentationChange }: {
  arrival?: LocationArrival;
  visible: boolean;
  onPresentationChange: (visible: boolean) => void;
}) {
  const consumed = useRef(0);
  const lastShown = useRef(new Map<string, number>());
  const [presented, setPresented] = useState<LocationArrival>();

  useLayoutEffect(() => {
    if (!arrival || !visible) {
      // The opening title waits through narration and save recovery. Travel
      // occurring under another screen should not appear after it closes.
      if (arrival && !arrival.initial) consumed.current = arrival.sequence;
      setPresented(undefined);
      return;
    }
    if (arrival.sequence <= consumed.current) return;
    consumed.current = arrival.sequence;
    const now = performance.now();
    const previous = lastShown.current.get(arrival.mapId);
    if (!arrival.initial && !arrival.discovered && previous !== undefined && now - previous < REVISIT_DELAY_MS) {
      setPresented(undefined);
      return;
    }
    if (arrival.initial) lastShown.current.clear();
    lastShown.current.set(arrival.mapId, now);
    setPresented(arrival);
    const linger = window.setTimeout(() => setPresented(undefined), arrival.discovered ? DISCOVERY_DURATION_MS : ARRIVAL_DURATION_MS);
    return () => window.clearTimeout(linger);
  }, [arrival, visible]);

  const title = visible && presented?.sequence === arrival?.sequence ? presented : undefined;
  const presenting = Boolean(title);
  useLayoutEffect(() => onPresentationChange(presenting), [onPresentationChange, presenting]);

  return (
    <div className="location-arrival" role="status" aria-live="polite" aria-atomic="true">
      {title ? (
        <div
          className="location-arrival-banner"
          key={title.sequence}
          data-location={title.mapId}
          style={{ animationDuration: `${title.discovered ? DISCOVERY_DURATION_MS : ARRIVAL_DURATION_MS}ms` }}
        >
          <span className="location-arrival-name">{title.name}</span>
          <span className="location-arrival-detail">{title.discovered ? "Location discovered" : title.region}</span>
        </div>
      ) : null}
    </div>
  );
}
