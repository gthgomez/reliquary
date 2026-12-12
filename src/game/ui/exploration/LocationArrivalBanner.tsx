import { useLayoutEffect, useRef } from "react";
import type { ReliquaryGame } from "../../engine.ts";
import { placeArrival } from "../ui-geometry.ts";
import { LOCATION_DESCRIPTIONS } from "../../maps/location-descriptions.ts";
import type { LocationArrival } from "../../types.ts";

const discoveryLabels = {
  settlement: "Settlement reached",
  route: "Route found",
  region: "Region discovered",
  hidden: "Location discovered",
} as const;

export function LocationArrivalBanner({ game, arrival, durationMs, mapId }: {
  game: ReliquaryGame;
  arrival: LocationArrival;
  durationMs: number;
  mapId: string;
}) {
  const overlay = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const label = overlay.current;
    const viewport = label?.parentElement;
    const banner = label?.querySelector<HTMLElement>(".location-arrival-banner");
    const name = label?.querySelector<HTMLElement>(".location-arrival-name");
    const lore = label?.querySelector<HTMLElement>(".location-arrival-description");
    const canvas = viewport?.querySelector<HTMLCanvasElement>(".game-canvas");
    if (!label || !viewport || !banner || !name || !lore || !canvas) return;

    // Measure at mount and resize only. Read the final painted position,
    // including the camera correction and fractional movement between tiles.
    let top = 0, height = 0, heading = 0, description = 0, available = 0;
    const place = viewport.querySelector<HTMLElement>(".hud-place");
    let origin = 0, painted = 0, namedInHud = false, clearCenter = false;
    const measure = () => {
      top = label.offsetTop + banner.offsetTop;
      height = banner.offsetHeight;
      heading = name.offsetHeight;
      description = lore.offsetHeight;
      available = viewport.clientHeight;
      namedInHud = !!place && place.textContent === name.textContent && place.clientWidth > 0
        && place.scrollWidth <= place.clientWidth + 1;
      // Framed rooms have a shorter painting centered inside the stage.
      // Only the canvas, including its contain fit, carries the player.
      const rect = canvas.getBoundingClientRect();
      const style = getComputedStyle(canvas);
      clearCenter = style.getPropertyValue("--arrival-clear-center").trim() === "1";
      painted = style.objectFit === "contain" && canvas.width
        ? Math.min(rect.height, rect.width * canvas.height / canvas.width) : rect.height;
      origin = rect.top - viewport.getBoundingClientRect().top + (rect.height - painted) / 2;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(label);
    observer.observe(name);
    observer.observe(lore);
    observer.observe(viewport);
    observer.observe(canvas);
    const hud = viewport.querySelector(".top-stack");
    if (hud) observer.observe(hud);
    if (place) observer.observe(place);
    measure();
    let previous: number | null | undefined, extra: number | null | undefined;
    const stop = game.trackArrival((head, feet) => {
      const { shift, separate } = placeArrival(origin + head * painted, origin + feet * painted,
        top, height, heading, description, available, namedInHud, clearCenter);
      if (previous !== shift) {
        name.style.opacity = shift === null ? "0" : "";
        label.style.translate = shift ? `0 ${shift}px` : "";
        previous = shift;
      }
      if (extra !== separate) {
        // Keep the paragraph measured and available to screen readers.
        lore.style.opacity = separate === null ? "0" : "";
        lore.style.translate = separate ? `0 ${separate}px` : "";
        extra = separate;
      }
    });
    return () => {
      stop();
      observer.disconnect();
    };
  }, [game, arrival.sequence, mapId]);

  const description = LOCATION_DESCRIPTIONS[arrival.mapId] ?? arrival.region;
  const discoveryLabel = arrival.discoveryKind ? discoveryLabels[arrival.discoveryKind] : undefined;

  if (arrival.mapId !== mapId) {
    return discoveryLabel ? (
      <div className="app-status app-status-backed" data-notice-kind="discovery">
        <p role="status">Chronicle · {discoveryLabel} — {arrival.name}</p>
      </div>
    ) : null;
  }

  return (
    <div ref={overlay} className="location-arrival" role="status" aria-live="polite" aria-atomic="true">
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
